/**
 * ui.js
 * Shared UI helpers:
 *  - Event log
 *  - Session timer display
 *  - Question rendering & word count
 */

/* ─────────────────────────────────────────────
   EVENT LOG
───────────────────────────────────────────── */

/**
 * Append a timestamped entry to the event log.
 * @param {string} msg   - Message text
 * @param {string} type  - 'info' | 'ok' | 'warn' | 'danger'
 */
function logEvent(msg, type = 'info') {
  const now = new Date();
  const ts  = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');

  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.innerHTML = `<span class="log-time">${ts}</span><span class="log-msg">${msg}</span>`;

  const list = document.getElementById('logList');
  list.prepend(entry);

  // Cap log at 100 entries to avoid memory creep
  while (list.children.length > 100) {
    list.removeChild(list.lastChild);
  }
}

function clearLog() {
  document.getElementById('logList').innerHTML = '';
}

/* ─────────────────────────────────────────────
   TIMER
───────────────────────────────────────────── */

function updateTimerDisplay() {
  const rem = S.totalSecs - S.elapsedSecs;
  if (rem < 0) return;

  const m  = String(Math.floor(rem / 60)).padStart(2, '0');
  const sc = String(rem % 60).padStart(2, '0');

  const timerEl = document.getElementById('timerDisplay');
  timerEl.textContent = `${m}:${sc}`;

  // Colour urgency
  if      (rem < 300) timerEl.className = 'timer-display urgent';
  else if (rem < 600) timerEl.className = 'timer-display warn';
  else                timerEl.className = 'timer-display';

  // Progress bar
  const pct  = (rem / S.totalSecs) * 100;
  const fill = document.getElementById('timerFill');
  fill.style.width      = pct + '%';
  fill.style.background = rem < 300 ? 'var(--c-red)' : rem < 600 ? 'var(--c-amber)' : 'var(--c-accent)';
}

/* ─────────────────────────────────────────────
   QUESTIONS
───────────────────────────────────────────── */

function loadQuestion() {
  const q = QUESTIONS[S.qIndex];

  document.getElementById('qTag').textContent =
    `Question ${S.qIndex + 1} / ${QUESTIONS.length}  ·  ${q.tag}`;
  document.getElementById('qText').textContent = q.text;
  document.getElementById('answerArea').value  = '';
  updateWordCount();

  // Update progress dots
  QUESTIONS.forEach((_, i) => {
    const dot = document.getElementById(`qd${i}`);
    if      (i < S.qIndex)  dot.className = 'q-dot done';
    else if (i === S.qIndex) dot.className = 'q-dot active';
    else                    dot.className = 'q-dot';
  });

  // Last question → change button label
  document.getElementById('nextBtn').textContent =
    S.qIndex === QUESTIONS.length - 1 ? 'Submit ✓' : 'Next →';
}

function nextQuestion() {
  if (S.terminated) return;

  if (S.qIndex < QUESTIONS.length - 1) {
    S.qIndex++;
    loadQuestion();
    logEvent(`Moved to Question ${S.qIndex + 1}`, 'info');
  } else {
    // All done
    document.getElementById('qText').textContent =
      '✅ All answers submitted. Please wait — the interviewer has been notified.';
    document.getElementById('answerArea').style.display = 'none';
    document.querySelector('.q-footer').style.display   = 'none';
    document.getElementById('sessionText').textContent  = 'Submitted';
    logEvent('All answers submitted', 'ok');
  }
}

function clearAns() {
  document.getElementById('answerArea').value = '';
  updateWordCount();
}

function updateWordCount() {
  const text  = document.getElementById('answerArea').value.trim();
  const words = text === '' ? 0 : text.split(/\s+/).length;
  document.getElementById('wordCount').textContent =
    words + (words === 1 ? ' word' : ' words');
}

// Live word count on every keystroke
document.addEventListener('DOMContentLoaded', () => {
  const ta = document.getElementById('answerArea');
  if (ta) ta.addEventListener('input', updateWordCount);
});