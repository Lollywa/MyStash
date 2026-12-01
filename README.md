# MyStash

MyStash is a mobile-first personal collection of small tools and features. The app currently includes Tic-Tac-Toe, a Skyjo score counter, a stopwatch, and Bewerbsgruppen Training.

## Features

- **Tic-Tac-Toe:** Two-player game on one device with round and score tracking.
- **Skyjo score counter:** 2–8 players, per-round score entry, caller doubling rule, cumulative scores, round history, undo, automatic game end at 100 points, and final ranking. The active game is saved locally in the browser.
- **Stopwatch:** Millisecond display, start/resume, lap and stop/reset controls, overall and split lap times, Media Session transport controls (where supported), best-effort hardware volume-key shortcuts (browser-dependent), and vibration feedback where supported.
- **Bewerbsgruppen Training:** Calendar view with runs by date, guided cumulative split entry, selectable faults and penalty seconds, configurable tags for suction equipment and scoring, fixed team positions with position-specific tags, focused split editing, and Supabase cloud sync.

## Project structure

## Supabase cloud storage for Bewerbsgruppen Training

1. Create a Supabase project.
2. Run \`supabase/migrations/20261201000100_bwg_training_cloud.sql\` in the Supabase SQL Editor.
3. Copy the Project URL and the Publishable Key into \`js/core/cloud-config.js\`. Do not use a secret or service-role key in the browser.
4. In Supabase Auth URL Configuration, set the Site URL to the deployed MyStash address and add that address (plus any local development URL) to the allowed Redirect URLs.
5. Open Bewerbsgruppen Training on each device and request a magic link using the same email address.

The app stores run records and settings in Supabase Postgres. Row Level Security restricts access to the authenticated user's own rows. Existing local training data is merged into the cloud on first login and removed from the local training-data key after a successful upload. The Supabase Auth session remains stored locally so the user stays signed in.
