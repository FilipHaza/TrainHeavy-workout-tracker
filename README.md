# TrainHeavy

Offline-first, mobile-first **PWA workout tracker** for gym strength training and calisthenics. Built with React, TypeScript, Tailwind CSS, Dexie.js (IndexedDB), Recharts, and Workbox.

**Live App:** [filiphaza.github.io/Workout-tracker](https://filiphaza.github.io/Workout-tracker/)

## Key Features

- **100% Offline-First & Private PWA**:
  - Installable on iOS/Android Home Screen (`manifest.webmanifest`, Workbox Service Worker, `navigator.storage.persist()`).
  - All workouts, templates, custom exercises, and bodyweight logs stay strictly on your device in IndexedDB — zero accounts, zero tracking, zero external font or API requests.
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

## Optional Cloud Sync (Bring Your Own Firebase)

TrainHeavy works 100% locally out of the box. If you want automatic multi-device sync (iPhone PWA ↔ desktop) backed by your **own** free Firebase Spark project:

1. Create a free Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
2. Enable **Authentication → Sign-in method → Email/Password**, then create your personal user in **Authentication → Users → Add user**.
3. Create a **Cloud Firestore** database (e.g. `eur3` Europe) in production mode and paste [`firestore.rules`](firestore.rules) into the **Rules** tab (replace `YOUR_EMAIL@example.com` with your email).
4. In **Project Settings → General → Your apps**, register a Web App and copy `apiKey`, `authDomain`, `projectId`, and `appId`:
   - **Self-hosted fork**: add them as GitHub Actions Repository Variables (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`) or in a local `.env` (see [`.env.example`](.env.example)).
   - **Without forking**: open **Settings → Cloud Sync → Use Custom Firebase Project (BYO)** and enter those 4 values directly in your browser.

## Deployment

Pushes to `main` automatically run typecheck, Vitest unit tests, production build, and deploy to **GitHub Pages** via [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml).

The build outputs a pure static SPA in `dist/` and also includes SPA routing configs for Vercel (`vercel.json`) and Cloudflare Pages / Netlify (`public/_redirects`).

## License & Attribution

Licensed under the [MIT License](LICENSE).

Anatomical SVG body map paths are powered by [body-muscles](https://github.com/vulovix/body-muscles) (Apache-2.0, Copyright 2024 Ivan Vulović).
