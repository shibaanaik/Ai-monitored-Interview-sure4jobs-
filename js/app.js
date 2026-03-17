/**
 * app.js
 * Bootstraps the interview session and main loop.
 */

async function bootSession() {
  const btn     = document.getElementById('startBtn');
  const spinner = document.getElementById('btnSpinner');
  const label   = document.getElementById('btnLabel');

  btn.disabled          = true;
  btn.classList.add('loading');
  spinner.style.display = 'block';
  label.textContent     = 'Requesting camera…';

  // ── Step 1: Explicitly request camera permission ──────────────
  // Do this BEFORE MediaPipe so Chrome shows the permission popup
  // and we get a clear, catchable error if the user denies.
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' },
      audio: false,
    });
  } catch (err) {
    let msg = '⚠ Camera failed — try again.';
    if (err.name === 'NotAllowedError') {
      msg = '⚠ Camera blocked. Click the 🔒 icon in address bar → Camera → Allow, then refresh.';
    } else if (err.name === 'NotFoundError') {
      msg = '⚠ No camera detected. Plug in a webcam and refresh.';
    } else if (err.name === 'NotReadableError') {
      msg = '⚠ Camera in use by another app (Teams/Zoom/Discord). Close them and refresh.';
    } else if (err.name === 'OverconstrainedError') {
      // retry without resolution constraints
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (e2) {
        label.textContent     = '⚠ Camera fallback failed: ' + e2.message;
        btn.disabled          = false;
        btn.classList.remove('loading');
        spinner.style.display = 'none';
        return;
      }
    }

    if (!stream) {
      label.textContent     = msg;
      btn.disabled          = false;
      btn.classList.remove('loading');
      spinner.style.display = 'none';
      console.error('[camera]', err.name, err.message);
      return;
    }
  }

  // ── Step 2: Attach stream to <video> ──────────────────────────
  label.textContent = 'Camera ready — loading AI models…';
  const videoEl     = document.getElementById('videoEl');
  videoEl.srcObject = stream;

  await new Promise((res) => {
    videoEl.onloadedmetadata = () => { videoEl.play(); res(); };
  });

  document.getElementById('camPlaceholder').style.display = 'none';

  // ── Step 3: Init MediaPipe (reuses existing stream) ───────────
  try {
    await initFaceMesh(stream);
  } catch (err) {
    label.textContent     = '⚠ AI model failed to load. Check internet and refresh.';
    btn.disabled          = false;
    btn.classList.remove('loading');
    spinner.style.display = 'none';
    console.error('[facemesh]', err);
    return;
  }

  // ── Step 4: Show app ──────────────────────────────────────────
  document.getElementById('splash').style.display = 'none';
  document.getElementById('app').classList.add('visible');

  S.active = true;
  document.getElementById('topSessionId').textContent  = 'SESSION ' + S.sessionId;
  document.getElementById('camStatusDot').className    = 'status-dot live';
  document.getElementById('camStatusText').textContent = 'Live';
  document.getElementById('sessionDot').className      = 'status-dot live';
  document.getElementById('sessionText').textContent   = 'Monitoring';

  // ── Step 5: Start monitors ────────────────────────────────────
  initTabMonitor();
  initClipboardBlock();
  loadQuestion();
  startMainTicker();

  logEvent('Session started · ' + S.sessionId, 'ok');
}

/* ─────────────────────────────────────────────
   MAIN 1-SECOND TICKER
───────────────────────────────────────────── */
function startMainTicker() {
  const interval = setInterval(() => {
    if (!S.active || S.terminated) { clearInterval(interval); return; }
    S.elapsedSecs++;
    updateTimerDisplay();
    tickEyeLip();
  }, 1000);
}