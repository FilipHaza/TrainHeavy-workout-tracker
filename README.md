# TrainHeavy

Offline-first, mobile-first **PWA workout tracker** for gym strength training and calisthenics. Built with React, TypeScript, Tailwind CSS, Dexie.js (IndexedDB), Recharts, and Workbox.

**Live App:** [filiphaza.github.io/TrainHeavy-workout-tracker](https://filiphaza.github.io/TrainHeavy-workout-tracker/)

> **Why I built this:** TrainHeavy started as a personal project because I didn't want to pay recurring subscriptions for overpriced workout tracking apps. I'm sharing it publicly on GitHub so anyone can use it for free — 100% locally in their browser, or paired with their own free Firebase database for automatic multi-device sync.

## Screenshots

| Home & Weekly Muscle Map | Live Workout Logging | Exercise Anatomy & Progress |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" alt="Home Weekly Dashboard" width="240" /> | <img src="docs/screenshots/workout.png" alt="Active Workout Logging" width="240" /> | <img src="docs/screenshots/exercise.png" alt="Exercise Muscle Map" width="240" /> |

## Key Features

- **100% Offline-First & Private PWA**:
  - Installable on iOS/Android Home Screen (`manifest.webmanifest`, Workbox Service Worker, `navigator.storage.persist()`).
  - All workouts, templates, custom exercises, and bodyweight logs stay strictly on your device in IndexedDB — zero accounts, zero tracking, zero external font or API requests by default.
- **Optional Cloud Sync (Bring Your Own Firebase)**:
  - Pair the app with your own free **Firebase (Auth + Firestore)** project for automatic two-way sync between iPhone PWA and desktop — without relying on anyone else's server.
- **Home Weekly Dashboard & Bodyweight Tracker**:
  - Interactive Mon–Sun weekly calendar with completed workout drill-down and total workouts counter.
  - Weekly **18-muscle anatomical body map** showing primary/secondary muscle volume trained that week.
  - Profile settings (name, height, goal weight) and bodyweight log with trend chart.
- **Anatomical Muscle Body Maps**:
  - 18-muscle granular split (`upper_chest`, `lower_chest`, `front_delts`, `side_delts`, `rear_delts`, `lats`, `upper_back`, `lower_back`, `biceps`, `triceps`, `forearms`, `abs`, `obliques`, `quads`, `hamstrings`, `glutes`, `adductors`, `calves`) rendered on front & back SVG silhouettes.
  - Shown on individual exercises, workout templates, finished workouts, and the Home weekly overview.
- **Strength & Calisthenics Tracking**:
  - Supports `weight_reps`, `bodyweight_reps`, `weighted_bodyweight (+kg)`, `assisted_bodyweight (-kg)`, `duration (MM:SS)`, and `weighted_duration (+kg & MM:SS)`.
  - **Unilateral `R/L` pairs**: toggle unilateral mode on any exercise during a workout to log paired Right & Left sets cleanly.
  - **Timed Hold Stopwatch**: built-in `MM:SS` stopwatch with manual entry fallback for static holds.
  - Custom exercise creation and deletion.
- **Smart Live Workout Logging**:
  - Starter templates (`Upper A`, `Lower A`, `Calisthenics & Core`) + custom template builder and post-workout template sync.
  - Live exercise reordering, supersets, workout/exercise notes, and quick discard without saving.
  - Set types: Warm-up (`W`), Working (`1, 2, ...`), Dropset (`D`), Failure (`F`).
  - Effort tracking in **RPE (6–10)** or **RIR (0–4+)** with bidirectional conversion.
  - **Warm-up-independent Previous pairing**: Working sets match prior working sets regardless of warm-up set count, with 1-tap copy and instant fill.
  - Czech mobile keyboard friendly: accepts both `,` and `.` decimals in `inputMode="decimal"`.
  - Timestamp-based Rest Timer with optional Screen Wake Lock and completion chime/vibration.
- **History, Progress Charts & PR Engine**:
  - Monthly calendar + chronological workout history with quick delete and inline post-workout editing.
  - Automatic PR detection (skipping warm-ups, lower-is-better for assisted bodyweight, no meaningless Epley 1RM for bodyweight/duration exercises).
- **Backup & Arrow Migration**:
  - 1-tap Web Share / download JSON backup (merge or replace restore with schema validation) and RFC 4180 CSV export (with formula-injection protection).
  - Smart CSV/Arrow importer with column mapping and AI screenshot extraction prompt.

## Optional Cloud Sync: How to Pair with Firebase (~3 min)

TrainHeavy works 100% locally out of the box with no account required. If you want automatic backup and sync across your devices using your **own** free Firebase **Spark** project (never pauses, no credit card required):

1. **Create a Firebase project:** Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Create a project** (Spark Free plan).
2. **Enable Email/Password Auth & add your user:**
   - Open **Build → Authentication → Get started → Sign-in method**, enable **Email/Password**, and click **Save**.
   - Switch to the **Users** tab → **Add user** and create your personal email & password.
3. **Create Firestore Database & lock it to your account:**
   - Open **Build → Firestore Database → Create database**, choose a region (e.g. `eur3` Europe), select **Start in production mode** (skip scheduled backups), and click **Create**.
   - Open the **Rules** tab, paste the contents of [`firestore.rules`](firestore.rules), replace `'YOUR_EMAIL@example.com'` with your email from step 2, and click **Publish**.
4. **Get your 4 Web App config values:**
   - Open **Project Settings → General → Your apps**, click **`</>` (Web)** to register an app, and copy `apiKey`, `authDomain`, `projectId`, and `appId`.
5. **Connect in TrainHeavy:**
   - **Quickest (no fork needed):** Open **Settings → Cloud Sync (Firebase) → Use Custom Firebase Project (BYO)**, paste the 4 values, click **Save Config**, and sign in with your email & password. Your config stays locally on your device.
   - **Self-hosted fork:** Add the 4 values as GitHub Actions Repository Variables (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`) or in a local `.env` file (see [`.env.example`](.env.example)), then run the deploy workflow.

## Development

```bash
npm install
npm run dev
```

## Verification & Build

```bash
npm run typecheck
npm run test
npm run build
npm run preview
```

## Deployment

Pushes to `main` automatically run typecheck, Vitest unit tests, production build, and deploy to **GitHub Pages** via [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml).

The build outputs a pure static SPA in `dist/` and also includes SPA routing configs for Vercel (`vercel.json`) and Cloudflare Pages / Netlify (`public/_redirects`).

## License & Attribution

Licensed under the [MIT License](LICENSE).

Anatomical SVG body map paths are powered by [body-muscles](https://github.com/vulovix/body-muscles) (Apache-2.0, Copyright 2024 Ivan Vulović).
