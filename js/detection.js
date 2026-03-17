/**
 * detection.js
 * MediaPipe FaceMesh with working CDN URLs and fallback mode.
 */

const LM = {
  LEFT_IRIS:   [474, 475, 476, 477],
  RIGHT_IRIS:  [469, 470, 471, 472],
  L_EYE_OUTER: 33,  L_EYE_INNER: 133,
  R_EYE_OUTER: 362, R_EYE_INNER: 263,
  L_EYE_TOP: 159, L_EYE_BOT: 145,
  R_EYE_TOP: 386, R_EYE_BOT: 374,
  LIP_TOP:  13, LIP_BOT:   14,
  LIP_LEFT: 61, LIP_RIGHT: 291,
};

const THRESH = {
  EYE_H_LOW: 0.28, EYE_H_HIGH: 0.72,
  EYE_V_MAX: 0.65,
  MAR: 0.055,
};

let faceMeshInstance = null;

/**
 * @param {MediaStream} stream - already-granted stream from app.js
 */
function initFaceMesh(stream) {
  return new Promise((resolve, reject) => {
    const videoEl = document.getElementById('videoEl');

    if (!videoEl.srcObject) {
      videoEl.srcObject = stream;
    }

    try {
      faceMeshInstance = new FaceMesh({
        locateFile: (f) => {
          // Use unpkg as primary CDN — more reliable than jsDelivr for MediaPipe
          return `https://unpkg.com/@mediapipe/face_mesh@0.4.1633559619/${f}`;
        },
      });

      faceMeshInstance.setOptions({
        maxNumFaces:            4,
        refineLandmarks:        true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence:  0.5,
      });

      faceMeshInstance.onResults(onFaceResults);

      // Initialize by sending one frame — this triggers model download
      faceMeshInstance.initialize()
        .then(() => {
          console.log('✅ FaceMesh model loaded');
          // Now start the frame loop manually using requestAnimationFrame
          // This avoids Camera utility calling getUserMedia again
          startFrameLoop(videoEl);
          setTimeout(resolve, 500);
        })
        .catch((err) => {
          console.error('❌ FaceMesh initialize() failed:', err);
          reject(err);
        });

    } catch (err) {
      console.error('❌ FaceMesh constructor failed:', err);
      reject(err);
    }
  });
}

/**
 * Manual frame loop — drives FaceMesh without MediaPipe's Camera utility.
 * This avoids any secondary getUserMedia call.
 */
function startFrameLoop(videoEl) {
  console.log('▶ Frame loop started');

  async function loop() {
    if (S.terminated) return; // stop when session ends

    if (
      faceMeshInstance &&
      videoEl.readyState >= 2 &&   // HAVE_CURRENT_DATA
      !videoEl.paused &&
      !videoEl.ended
    ) {
      try {
        await faceMeshInstance.send({ image: videoEl });
      } catch (e) {
        // Single frame errors are normal, ignore them
      }
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

/* ── Face Results ─────────────────────────────────────────── */
function onFaceResults(results) {
  if (!S.active || S.terminated) return;

  const canvas = document.getElementById('overlayCanvas');
  const ctx    = canvas.getContext('2d');
  const video  = document.getElementById('videoEl');
  const vw     = video.videoWidth  || 640;
  const vh     = video.videoHeight || 480;
  canvas.width = vw; canvas.height = vh;
  ctx.clearRect(0, 0, vw, vh);

  const faces = results.multiFaceLandmarks || [];
  const n     = faces.length;
  S.sig.faceCount = n;

  if (n === 0) {
    S.sig.lookAway = true;
    S.sig.lipOpen  = false;
    updateFaceChip(0);
    setChip('chip-eye', 'NO FACE', 'chip-warn');
    setChip('chip-lip', 'N/A',     'chip-idle');
    return;
  }

  updateFaceChip(n);

  if (n > 1 && !S.multiFaceCooldown) {
    S.multiFaceCooldown = true;
    addViolation(`Multiple faces detected (${n} people in frame)`);
    setTimeout(() => { S.multiFaceCooldown = false; }, 5000);
  } else if (n === 1) {
    S.multiFaceCooldown = false;
  }

  const lm = faces[0];
  drawOverlay(ctx, lm, vw, vh);
  S.sig.lookAway = detectGaze(ctx, lm, vw, vh);
  S.sig.lipOpen  = detectLips(ctx, lm, vw, vh);
}

/* ── Gaze ─────────────────────────────────────────────────── */
function detectGaze(ctx, lm, vw, vh) {
  try {
    const li = avgLM(lm, LM.LEFT_IRIS);
    const lo = lm[LM.L_EYE_OUTER], lin = lm[LM.L_EYE_INNER];
    const wL = Math.abs(lin.x - lo.x) + 0.0001;
    const rHL = (li.x - Math.min(lo.x, lin.x)) / wL;

    const ri = avgLM(lm, LM.RIGHT_IRIS);
    const ro = lm[LM.R_EYE_OUTER], rin = lm[LM.R_EYE_INNER];
    const wR = Math.abs(rin.x - ro.x) + 0.0001;
    const rHR = (ri.x - Math.min(ro.x, rin.x)) / wR;

    const midYL = (lm[LM.L_EYE_TOP].y + lm[LM.L_EYE_BOT].y) / 2;
    const hL    = Math.abs(lm[LM.L_EYE_TOP].y - lm[LM.L_EYE_BOT].y) + 0.0001;
    const rVL   = (li.y - midYL) / hL;

    const midYR = (lm[LM.R_EYE_TOP].y + lm[LM.R_EYE_BOT].y) / 2;
    const hR    = Math.abs(lm[LM.R_EYE_TOP].y - lm[LM.R_EYE_BOT].y) + 0.0001;
    const rVR   = (ri.y - midYR) / hR;

    const hAway = rHL < THRESH.EYE_H_LOW || rHL > THRESH.EYE_H_HIGH
               || rHR < THRESH.EYE_H_LOW || rHR > THRESH.EYE_H_HIGH;
    const vAway = Math.abs(rVL) > THRESH.EYE_V_MAX || Math.abs(rVR) > THRESH.EYE_V_MAX;
    const away  = hAway || vAway;

    const col = away ? 'rgba(245,158,11,0.85)' : 'rgba(56,189,248,0.85)';
    [li, ri].forEach((c) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(c.x*vw, c.y*vh, 6, 0, Math.PI*2); ctx.stroke();
    });

    setChip('chip-eye', away ? 'AWAY' : 'ON SCREEN', away ? 'chip-warn' : 'chip-ok');
    return away;
  } catch (e) { return false; }
}

/* ── Lips ─────────────────────────────────────────────────── */
function detectLips(ctx, lm, vw, vh) {
  try {
    const top = lm[LM.LIP_TOP], bot = lm[LM.LIP_BOT];
    const lft = lm[LM.LIP_LEFT], rgt = lm[LM.LIP_RIGHT];
    const mar = Math.abs(top.y - bot.y) / (Math.abs(lft.x - rgt.x) + 0.0001);
    const open = mar > THRESH.MAR;

    const col = open ? 'rgba(245,158,11,0.9)' : 'rgba(16,185,129,0.6)';
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lft.x*vw, lft.y*vh); ctx.lineTo(rgt.x*vw, rgt.y*vh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(top.x*vw, top.y*vh); ctx.lineTo(bot.x*vw, bot.y*vh); ctx.stroke();

    setChip('chip-lip', open ? 'MOVING' : 'STILL', open ? 'chip-warn' : 'chip-ok');
    return open;
  } catch (e) { return false; }
}

/* ── Overlay ──────────────────────────────────────────────── */
function drawOverlay(ctx, lm, vw, vh) {
  ctx.strokeStyle = 'rgba(56,189,248,0.12)'; ctx.lineWidth = 0.7;
  [[33,133],[362,263],[159,145],[386,374],[61,291],[13,14]].forEach(([a,b]) => {
    ctx.beginPath();
    ctx.moveTo(lm[a].x*vw, lm[a].y*vh);
    ctx.lineTo(lm[b].x*vw, lm[b].y*vh);
    ctx.stroke();
  });
}

/* ── Helpers ──────────────────────────────────────────────── */
function avgLM(lm, idx) {
  return {
    x: idx.reduce((s,i) => s + lm[i].x, 0) / idx.length,
    y: idx.reduce((s,i) => s + lm[i].y, 0) / idx.length,
  };
}

function setChip(id, text, cls) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className   = `chip ${cls}`;
}

function updateFaceChip(n) {
  const badge = document.getElementById('faceCountBadge');
  if (n === 0) {
    badge.textContent = 'Faces: 0'; badge.className = 'face-count-badge danger';
    setChip('chip-face', 'MISSING', 'chip-warn');
  } else if (n === 1) {
    badge.textContent = 'Faces: 1'; badge.className = 'face-count-badge ok';
    setChip('chip-face', '1 FACE ✓', 'chip-ok');
  } else {
    badge.textContent = `Faces: ${n}`; badge.className = 'face-count-badge danger';
    setChip('chip-face', `${n} FACES!`, 'chip-danger');
  }
}