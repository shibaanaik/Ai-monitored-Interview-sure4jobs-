/**
 * violations.js
 * Manages:
 *  - Violation counter + UI updates
 *  - Alert modal queue
 *  - Session termination
 */

// Queue so multiple simultaneous violations show one at a time
const alertQueue  = [];
let   alertShowing = false;

/* ─────────────────────────────────────────────
   ADD VIOLATION
───────────────────────────────────────────── */

/**
 * Register a new violation, update UI, and queue an alert.
 * @param {string} reason - Human-readable description.
 */
function addViolation(reason) {
  if (S.terminated) return;

  S.violations++;
  logEvent(`VIOLATION: ${reason}`, 'danger');
  updateViolationUI();
  queueAlert(reason);

  // Terminate on 5th violation
  if (S.violations >= 5) {
    setTimeout(terminateSession, 500);
  }
}

/* ─────────────────────────────────────────────
   VIOLATION UI
───────────────────────────────────────────── */

function updateViolationUI() {
  const v     = S.violations;
  const big   = document.getElementById('vBig');
  const state = document.getElementById('vState');

  big.textContent = v;

  // Determine severity class
  const cls = v >= 3 ? 'danger' : v >= 1 ? 'warn' : '';
  big.className   = `v-big ${cls}`;
  state.className = `v-state ${cls}`;

  // Status label
  if      (v === 0) state.textContent = 'Session Normal';
  else if (v <= 2)  state.textContent = '⚠ Warning Issued';
  else if (v <= 4)  state.textContent = '🔴 High Risk Alert';
  else              state.textContent = '❌ Terminated';

  // Segment fill (5 dots)
  for (let i = 0; i < 5; i++) {
    const seg    = document.getElementById(`vs${i}`);
    const filled = i < v;
    seg.className = filled ? `v-seg filled ${cls}` : 'v-seg';
  }

  // Topbar status dot
  if (v >= 3) {
    document.getElementById('sessionDot').className    = 'status-dot alert';
    document.getElementById('sessionText').textContent = 'High Risk';
  } else if (v >= 1) {
    document.getElementById('sessionDot').className    = 'status-dot warn';
    document.getElementById('sessionText').textContent = 'Violation';
  }
}

/* ─────────────────────────────────────────────
   ALERT MODAL
───────────────────────────────────────────── */

function queueAlert(reason) {
  alertQueue.push(reason);
  if (!alertShowing) drainAlertQueue();
}

function drainAlertQueue() {
  if (S.terminated || alertQueue.length === 0) {
    alertShowing = false;
    return;
  }

  alertShowing = true;
  const reason = alertQueue.shift();
  const v      = S.violations;
  const isHigh = v >= 3;

  // Style the card
  const card = document.getElementById('alertCard');
  card.className = `alert-card ${isHigh ? 'danger-card' : 'warn-card'}`;

  document.getElementById('alertEmoji').textContent = isHigh ? '🔴' : '⚠️';
  document.getElementById('alertTitle').textContent = isHigh
    ? `Critical Alert — ${v} Violations`
    : 'Violation Detected';

  const remaining = 5 - v;
  document.getElementById('alertMsg').textContent =
    reason + (isHigh && remaining > 0
      ? `\n\n${remaining} violation(s) remaining before termination.`
      : '');

  document.getElementById('alertVCount').textContent = v;

  document.getElementById('alertModal').classList.add('show');
}

/**
 * Called when the candidate clicks "I Understand".
 */
function dismissAlert() {
  document.getElementById('alertModal').classList.remove('show');
  setTimeout(drainAlertQueue, 200);
}

/* ─────────────────────────────────────────────
   TERMINATION
───────────────────────────────────────────── */

function terminateSession() {
  S.terminated = true;
  S.active     = false;

  // Close modal if open
  document.getElementById('alertModal').classList.remove('show');

  // Show termination screen
  const ts = document.getElementById('terminateScreen');
  ts.classList.add('show');

  // Show final stats
  document.getElementById('termStats').innerHTML =
    `Tab switches: ${S.tabSwitches} &nbsp;·&nbsp; ` +
    `Clipboard attempts: ${S.clipAttempts} &nbsp;·&nbsp; ` +
    `Eye away: ${S.eyeAwayCumulative}s &nbsp;·&nbsp; ` +
    `Lip active: ${S.lipActiveCumulative}s`;

  // Update topbar
  document.getElementById('sessionDot').className    = 'status-dot alert';
  document.getElementById('sessionText').textContent = 'Terminated';

  logEvent('SESSION TERMINATED — violation limit exceeded', 'danger');
}