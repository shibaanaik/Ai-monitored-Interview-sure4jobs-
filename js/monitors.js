/**
 * monitors.js
 * Handles:
 *  - Tab visibility / window focus monitoring
 *  - Clipboard blocking (copy, cut, paste, contextmenu)
 *  - Per-second eye & lip streak timers
 */

/* ─────────────────────────────────────────────
   TAB SWITCH + WINDOW FOCUS
───────────────────────────────────────────── */

function initTabMonitor() {
  // Fires when candidate switches tabs or minimises the window
  document.addEventListener('visibilitychange', () => {
    if (!S.active || S.terminated) return;

    if (document.hidden) {
      // Left the tab
      S.tabSwitches++;
      document.getElementById('mc-tabs').textContent = S.tabSwitches;
      setChip('chip-tab', 'AWAY', 'chip-danger');
      setTopbarAlert('Tab Switch!', 'alert');
      addViolation('Tab switch / browser minimised');
    } else {
      // Returned to tab
      setChip('chip-tab', 'FOCUSED', 'chip-ok');
      setTopbarAlert('Monitoring', 'live');
      logEvent('Returned to session tab', 'ok');
    }
  });

  // Fires when another window steals focus (but tab is still visible)
  window.addEventListener('blur', () => {
    if (!S.active || S.terminated) return;
    setChip('chip-tab', 'BLUR', 'chip-warn');
  });

  window.addEventListener('focus', () => {
    if (!S.active || S.terminated) return;
    setChip('chip-tab', 'FOCUSED', 'chip-ok');
  });
}

/* ─────────────────────────────────────────────
   CLIPBOARD BLOCKING
───────────────────────────────────────────── */

function initClipboardBlock() {
  const BLOCKED_EVENTS = ['copy', 'cut', 'paste', 'contextmenu'];

  BLOCKED_EVENTS.forEach((eventName) => {
    document.addEventListener(
      eventName,
      (e) => {
        if (!S.active || S.terminated) return;

        // Block the action
        e.preventDefault();
        e.stopImmediatePropagation();

        // Update counters + UI
        S.clipAttempts++;
        document.getElementById('mc-clip').textContent = S.clipAttempts;
        flashClipChip();
        showClipboardToast();
        addViolation(`Clipboard (${eventName}) attempt blocked`);
      },
      true  // capture phase — fires before any other handler
    );
  });
}

function flashClipChip() {
  const el = document.getElementById('chip-clip');
  el.textContent = 'BLOCKED!';
  el.className   = 'chip chip-danger';
  setTimeout(() => {
    el.textContent = 'BLOCKED';
    el.className   = 'chip chip-ok';
  }, 2000);
}

function showClipboardToast() {
  const toast = document.getElementById('clipToast');
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

/* ─────────────────────────────────────────────
   EYE & LIP SECOND-TICK TIMERS
   Called once per second by the main ticker in app.js
───────────────────────────────────────────── */

function tickEyeLip() {
  if (!S.active || S.terminated) return;

  // ── Eye Away ──────────────────────────────────────────
  if (S.sig.lookAway) {
    S.eyeAwayStreak++;
    S.eyeAwayCumulative++;

    // Progress bar
    const pct = Math.min((S.eyeAwayStreak / S.eyeViolThresh) * 100, 100);
    showProgress('prog-eye', 'progfill-eye', pct);
    document.getElementById('eye-timer-label').textContent =
      `Away ${S.eyeAwayStreak}s / ${S.eyeViolThresh}s threshold`;

    // Metric card
    const mc = document.getElementById('mc-eye');
    mc.textContent = S.eyeAwayCumulative + 's';
    mc.className   = 'mc-val' + (S.eyeAwayCumulative > 30 ? ' danger' : S.eyeAwayCumulative > 10 ? ' warn' : '');

    // Trigger violation once per cooldown window
    if (S.eyeAwayStreak >= S.eyeViolThresh && !S.eyeViolCooldown) {
      S.eyeViolCooldown = true;
      addViolation(`Looking away from screen for ${S.eyeViolThresh}+ seconds`);
      setTimeout(() => { S.eyeViolCooldown = false; }, 8000);
    }

  } else {
    // Reset streak, hide progress bar
    S.eyeAwayStreak = 0;
    hideProgress('prog-eye', 'progfill-eye');
    document.getElementById('eye-timer-label').textContent = '';
  }

  // ── Lip Active ────────────────────────────────────────
  if (S.sig.lipOpen) {
    S.lipActiveStreak++;
    S.lipActiveCumulative++;

    const pct = Math.min((S.lipActiveStreak / S.lipViolThresh) * 100, 100);
    showProgress('prog-lip', 'progfill-lip', pct);
    document.getElementById('lip-timer-label').textContent =
      `Active ${S.lipActiveStreak}s / ${S.lipViolThresh}s threshold`;

    const mc = document.getElementById('mc-lip');
    mc.textContent = S.lipActiveCumulative + 's';
    mc.className   = 'mc-val' + (S.lipActiveCumulative > 30 ? ' danger' : S.lipActiveCumulative > 10 ? ' warn' : '');

    if (S.lipActiveStreak >= S.lipViolThresh && !S.lipViolCooldown) {
      S.lipViolCooldown = true;
      addViolation(`Continuous lip movement for ${S.lipViolThresh}+ seconds`);
      setTimeout(() => { S.lipViolCooldown = false; }, 12000);
    }

  } else {
    S.lipActiveStreak = 0;
    hideProgress('prog-lip', 'progfill-lip');
    document.getElementById('lip-timer-label').textContent = '';
  }
}

/* ─────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────── */

function showProgress(trackId, fillId, pct) {
  document.getElementById(trackId).classList.add('show');
  const fill = document.getElementById(fillId);
  fill.style.width      = pct + '%';
  fill.style.background = pct >= 100 ? 'var(--c-red)' : 'var(--c-amber)';
}

function hideProgress(trackId, fillId) {
  document.getElementById(trackId).classList.remove('show');
  document.getElementById(fillId).style.width = '0%';
}

function setTopbarAlert(text, dotClass) {
  document.getElementById('sessionText').textContent = text;
  document.getElementById('sessionDot').className    = `status-dot ${dotClass}`;
}