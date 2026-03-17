/**
 * state.js
 * Single source of truth for all session data.
 */

const S = {
  // Session flags
  active:     false,
  terminated: false,

  // Counters
  violations:          0,
  tabSwitches:         0,
  clipAttempts:        0,
  eyeAwayCumulative:   0,   // total seconds ever looking away
  lipActiveCumulative: 0,   // total seconds lips were moving

  // Streak timers (reset when condition clears)
  eyeAwayStreak:  0,
  lipActiveStreak: 0,

  // Violation thresholds (seconds)
  eyeViolThresh: 10,
  lipViolThresh: 20,

  // Cooldown flags (prevents same violation firing repeatedly)
  eyeViolCooldown:   false,
  lipViolCooldown:   false,
  multiFaceCooldown: false,

  // Interview
  qIndex:    0,
  totalSecs: 30 * 60,   // 30-minute session
  elapsedSecs: 0,
  sessionId: generateSessionId(),

  // Live signals (written by detection.js, read by monitors.js)
  sig: {
    faceCount: 0,
    lookAway:  false,
    lipOpen:   false,
  },
};

/**
 * Generates a unique session ID like: SJ-A3F2-1K9X
 */
function generateSessionId() {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const time = Date.now().toString(36).slice(-4).toUpperCase();
  return `SJ-${rand}-${time}`;
}