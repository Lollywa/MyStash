# MyStash

MyStash is a mobile-first personal collection of small tools and features. The app currently includes Tic-Tac-Toe, a Skyjo score counter, a stopwatch, and Bewerbsgruppen Training.

## Features

- **Tic-Tac-Toe:** Two-player game on one device with round and score tracking.
- **Skyjo score counter:** 2–8 players, per-round score entry, caller doubling rule, cumulative scores, round history, undo, automatic game end at 100 points, and final ranking. The active game is saved locally in the browser.
- **Stopwatch:** Millisecond display, start/resume, lap and stop/reset controls, overall and split lap times, Media Session transport controls (where supported), best-effort hardware volume-key shortcuts (browser-dependent), and vibration feedback where supported.
- **Bewerbsgruppen Training:** Training-day calendar, planned training sessions, run entry with total and split times, optional penalties/fault points and notes. Training data is stored locally in the browser.

## Project structure

```text
MyStash/
├── assets/                         # App icons and static assets
├── css/
│   ├── app.css                     # Shared app and Tic-Tac-Toe styling
│   └── features/
│       ├── skyjo.css               # Skyjo-specific responsive styling
│       ├── stopwatch.css           # Stopwatch-specific responsive styling
│       └── bwg-training.css        # Bewerbsgruppen Training styling
├── js/
│   ├── app.js                      # Application entry point
│   ├── core/                       # Shared app infrastructure
│   │   ├── haptics.js
│   │   ├── navigation.js
│   │   └── theme.js
│   └── features/                   # Independent feature modules
│       ├── tic-tac-toe/
│       │   └── index.js
│       ├── skyjo/
│       │   ├── index.js            # Skyjo interface and game state
│       │   └── logic.js            # Pure scoring and ranking rules
│       ├── stopwatch/
│       │   ├── index.js            # Stopwatch controls and timing loop
│       │   └── logic.js            # Time formatting and lap calculations
│       └── bwg-training/
│           ├── index.js            # Calendar, training days and run entry
│           └── logic.js            # Time parsing and training data model
├── index.html
├── manifest.json
├── theme.json                      # Central MyStash color palette
└── sw.js                           # Service worker placeholder
```

## Training data

Bewerbsgruppen Training stores its data in the browser's local storage under `mystash:bwg-training:v1`. The first version covers training days, the month calendar, run times and optional split times. Tags, best-time evaluations and PDF export are planned for later iterations.

## Theme

Edit `theme.json` to change the MyStash color palette. The app loads its tokens into CSS custom properties at runtime. `css/app.css` also contains matching fallback values so the interface can render if the theme file is temporarily unavailable.

## Running locally

Serve the project from a local web server (ES modules and `fetch()` require HTTP(S) in normal browser use). For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.
