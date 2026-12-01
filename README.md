# MyStash

MyStash is a mobile-first personal collection of small tools and features. The app currently includes Tic-Tac-Toe, a Skyjo score counter, a stopwatch, and Bewerbsgruppen Training.

## Features

- **Tic-Tac-Toe:** Two-player game on one device with round and score tracking.
- **Skyjo score counter:** 2–8 players, per-round score entry, caller doubling rule, cumulative scores, round history, undo, automatic game end at 100 points, and final ranking. The active game is saved locally in the browser.
- **Stopwatch:** Millisecond display, start/resume, lap and stop/reset controls, overall and split lap times, Media Session transport controls (where supported), best-effort hardware volume-key shortcuts (browser-dependent), and vibration feedback where supported.
- **Bewerbsgruppen Training:** Calendar view with runs by date, guided cumulative split entry, selectable faults and penalty seconds, configurable tags for suction equipment and scoring, fixed team positions with position-specific tags, focused split editing, and Supabase cloud sync.

## Project structure

## Supabase cloud storage for Bewerbsgruppen Training

The production Supabase project is already provisioned in the Frankfurt region (\`eu-central-1\`), and the migration \`supabase/migrations/20261201000100_bwg_training_cloud.sql\` has been applied. The public Project URL and Publishable Key are configured in \`js/core/cloud-config.js\`. Never place a service-role or secret key in browser code.

### Auth URL configuration

In the Supabase Dashboard, open **Authentication → URL Configuration** and set:

- **Site URL:** \`https://lollywa.github.io/MyStash/\`
- **Additional Redirect URLs:** \`https://lollywa.github.io/MyStash/**\`

For local development, add the exact local app URL or a suitable local wildcard separately.

### Sign in and data ownership

1. Open Bewerbsgruppen Training on each device.
2. Request a magic link using the same email address on every device.
3. Open the link on the device where the user wants to sign in.

The app stores run records and settings in Supabase Postgres. Row Level Security restricts access to the authenticated user's own rows. Existing local training data is merged into the cloud on first login and removed from the local training-data key after a successful upload. The Supabase Auth session remains stored locally so the user stays signed in.
