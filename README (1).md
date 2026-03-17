# Sure4Job — AI Interview Monitoring System

> A fully client-side, browser-based AI proctoring system built for Sure4Job's technical hiring workflow. No backend required — everything runs in the browser using MediaPipe FaceMesh and vanilla JavaScript.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Folder Structure](#folder-structure)
- [Setup & Running](#setup--running)
- [How It Works](#how-it-works)
- [Detection Logic](#detection-logic)
- [Violation Rules](#violation-rules)
- [Configuration](#configuration)
- [Tech Stack](#tech-stack)

---

## Overview

When a candidate starts an interview session, the system:
- Captures their webcam feed in real time
- Runs AI-based face, eye, and lip detection on every frame
- Monitors tab switching and clipboard usage via browser events
- Tracks violations and terminates the session at 5 violations

---

## Features

| Feature | Status |
|---|---|
| Live webcam feed with AI overlay | ✅ |
| Face detection (0, 1, or multiple faces) | ✅ |
| Eye gaze estimation (looking away detection) | ✅ |
| Lip movement detection (talking detection) | ✅ |
| Tab switch / window blur detection | ✅ |
| Clipboard blocking (copy/cut/paste/right-click) | ✅ |
| Violation counter with progressive alerts | ✅ |
| Session termination at 5 violations | ✅ |
| 30-minute countdown timer | ✅ |
| Live event log with timestamps | ✅ |
| Session metrics dashboard | ✅ |

---

## Folder Structure

```
sure4job-monitor/
│
├── index.html              → Main HTML — layout, modals, script loading
│
├── css/
│   └── style.css           → Full design system, dark theme, animations
│
├── js/
│   ├── questions.js        → Interview questions array (edit to customise)
│   ├── state.js            → Single session state object (S) — shared by all files
│   ├── detection.js        → MediaPipe FaceMesh, eye gaze, lip detection, canvas overlay
│   ├── monitors.js         → Tab switch monitor, clipboard blocker, eye/lip timers
│   ├── violations.js       → Violation counter, alert modal queue, session termination
│   ├── ui.js               → Timer display, question renderer, word count, event log
│   └── app.js              → Boot sequence — camera permission, model load, session start
│
└── README.md
```

---

## Setup & Running

### Requirements
- **Google Chrome** or **Microsoft Edge** (Chromium-based)
- Internet connection (MediaPipe models load from CDN on first use ~6MB)
- A working webcam

### Option 1 — VS Code Live Server (Recommended)

1. Install the **Live Server** extension in VS Code
   - Press `Ctrl + Shift + X` → search **Live Server** by Ritwick Dey → Install
2. Open the `sure4job-monitor` folder in VS Code
   - `File → Open Folder → select the folder`
3. Right-click `index.html` → **Open with Live Server**
4. Browser opens at `http://127.0.0.1:5500`
5. Click **Grant Camera & Start**

### Option 2 — Python

```bash
cd sure4job-monitor
python -m http.server 8080
```
Open: `http://localhost:8080`

### Option 3 — Node.js

```bash
cd sure4job-monitor
npx serve .
```

> ⚠️ Must run on `localhost` or `https://` — browsers block camera access on bare `file://` URLs.

---

## How It Works

### Boot Sequence (`app.js`)

```
User clicks "Start"
       ↓
navigator.mediaDevices.getUserMedia()   ← explicit camera permission request
       ↓
Stream attached to <video> element
       ↓
faceMeshInstance.initialize()           ← downloads AI model from CDN (~6MB)
       ↓
requestAnimationFrame loop starts       ← sends each frame to FaceMesh
       ↓
Monitors + ticker initialised
       ↓
Session begins
```

### Per-Frame Detection Pipeline (`detection.js`)

```
<video> frame
       ↓
MediaPipe FaceMesh
       ↓
478 facial landmark points
       ↓
┌──────────────────────────────────────────────┐
│  Face count   →  multiFaceLandmarks.length   │
│  Eye gaze     →  iris landmark ratios        │
│  Lip movement →  mouth aspect ratio (MAR)    │
└──────────────────────────────────────────────┘
       ↓
S.sig.faceCount / S.sig.lookAway / S.sig.lipOpen updated
       ↓
Canvas overlay drawn (iris rings, mouth lines)
```

### Per-Second Violation Timers (`monitors.js`)

```
Every 1 second
       ↓
Read S.sig.lookAway → increment eyeAwayStreak
Read S.sig.lipOpen  → increment lipActiveStreak
       ↓
Streak >= threshold → addViolation()
Streak clears       → reset timer + hide progress bar
```

---

## Detection Logic

### Face Detection
- MediaPipe FaceMesh runs with `maxNumFaces: 4`
- Counts `results.multiFaceLandmarks.length` each frame
- **0 faces** → eye gaze defaults to "away"
- **2+ faces** → violation fired immediately (5s cooldown)

### Eye Gaze Estimation
Uses iris landmark positions (indices 469–477) from MediaPipe's refined landmarks:

```
Horizontal ratio = (iris_x - eye_outer_x) / eye_width
  → away if ratio < 0.28 or > 0.72

Vertical ratio = (iris_y - eyelid_midpoint_y) / eye_height
  → away if |ratio| > 0.65
```

The vertical threshold is intentionally relaxed (0.65) so natural up/down glances — thinking, reading — do not trigger false positives. Only extreme downward or upward gaze is flagged.

### Lip Movement Detection
Uses Mouth Aspect Ratio (MAR):

```
MAR = lip_gap_height / mouth_width
    = |lip_top_y - lip_bot_y| / |lip_left_x - lip_right_x|

Talking detected if MAR > 0.055
```

---

## Violation Rules

| Violations | Action |
|---|---|
| 1 – 2 | ⚠️ Warning modal shown |
| 3 – 4 | 🔴 High risk alert — remaining violations displayed |
| 5+ | ❌ Session permanently terminated |

### Violation Sources

| Trigger | Method | Threshold |
|---|---|---|
| Tab switch | `visibilitychange` event | Instant — 1 switch = 1 violation |
| Multiple faces | FaceMesh face count | Instant — debounced 5s |
| Clipboard attempt | `copy/cut/paste/contextmenu` blocked | Instant — 1 attempt = 1 violation |
| Looking away | Eye gaze streak timer | 10 continuous seconds |
| Talking (lip movement) | MAR streak timer | 20 continuous seconds |

---

## Configuration

All tunable settings are in `js/state.js`:

```js
eyeViolThresh: 10,   // seconds of continuous away-gaze before violation
lipViolThresh: 20,   // seconds of continuous lip movement before violation
totalSecs: 30 * 60,  // interview duration (default 30 minutes)
```

Detection thresholds are in `js/detection.js`:

```js
EYE_H_LOW:  0.28,  // horizontal gaze left boundary
EYE_H_HIGH: 0.72,  // horizontal gaze right boundary
EYE_V_MAX:  0.65,  // vertical gaze tolerance (higher = more lenient)
MAR:        0.055, // mouth aspect ratio for talking detection
```

Customise interview questions in `js/questions.js`:

```js
const QUESTIONS = [
  {
    text: "Your question here?",
    tag:  "Category · Subcategory"
  },
  // add as many as needed
];
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI | HTML5, CSS3, Vanilla JavaScript |
| AI / Face Detection | MediaPipe FaceMesh 0.4 |
| Camera | WebRTC `getUserMedia` API |
| Tab Monitoring | Page Visibility API |
| Fonts | Epilogue + DM Mono (Google Fonts) |
| Dev Server | VS Code Live Server |
| Backend | None — fully client-side |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Camera denied | Click 🔒 in address bar → Camera → Allow → hard refresh `Ctrl+Shift+R` |
| AI model fails to load | Check internet connection — models download ~6MB from CDN on first use |
| Wrong browser | Use Chrome or Edge only — Firefox has MediaPipe compatibility issues |
| Camera in use | Close Teams, Zoom, Discord, OBS before starting |
| Works on `file://` | It won't — must use Live Server or `localhost` |
| Eye detection too sensitive | Increase `EYE_V_MAX` in `detection.js` (try 0.70–0.80) |
| Lip detection too sensitive | Increase `MAR` in `detection.js` (try 0.07–0.09) |

---

## Demo

Record a 2–5 minute screen capture showing:
1. Setup screen and camera permission grant
2. Live face detection with overlay dots
3. Eye gaze chip changing when looking away
4. Lip movement chip activating when talking
5. Tab switch triggering a violation modal
6. Clipboard block toast appearing on Ctrl+C
7. Violation counter incrementing and colour changing

---

*Built for Sure4Job Technical Assignment — Sure4Job AI Proctoring System*
