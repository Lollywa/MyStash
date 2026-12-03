# MyStash

MyStash is a mobile-first personal collection of small tools and features.

## Features

- **Tic-Tac-Toe:** Two-player game on one device with round and score tracking.
- **Skyjo score counter:** 2–8 players, per-round score entry, caller doubling rule, cumulative scores, round history, undo, automatic game end at 100 points, and final ranking. The active game is saved locally in the browser.
- **Stopwatch:** Millisecond display, start/resume, lap and stop/reset controls, overall and split lap times, Media Session transport controls (where supported), best-effort hardware volume-key shortcuts (browser-dependent), and vibration feedback where supported.
- **FwSplit:** External access to the independent Bewerbsgruppen-Training application at [fwsplit.proell-oliver03.workers.dev](https://fwsplit.proell-oliver03.workers.dev/).

## Project structure

MyStash contains the three local features above. Bewerbsgruppen Training is maintained separately in the [FwSplit repository](https://github.com/Lollywa/FwSplit) and deployed independently on Cloudflare Workers.

The FwSplit card is an external navigation link. Its visibility can be controlled in the Developer Panel just like the local feature cards.
