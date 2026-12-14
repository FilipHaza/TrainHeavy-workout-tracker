# TrainHeavy

Offline-first, mobile-first **PWA workout tracker** for gym strength training and calisthenics. Built with React, TypeScript, Tailwind CSS, Dexie.js (IndexedDB), Recharts, and Workbox.

## Key Features

- **Offline-First PWA**: Installable on iOS/Android Home Screen (`manifest.webmanifest`, Workbox Service Worker, `navigator.storage.persist()`). Works 100% offline in gyms with zero signal.
- **Strength & Calisthenics Tracking**: Supports `weight_reps`, `bodyweight_reps`, `weighted_bodyweight (+kg)`, `assisted_bodyweight (-kg)`, `duration (sec)`, and `weighted_duration`.
- **Smart Live Workout Logging**:
  - Starter templates (`Upper A`, `Lower A`, `Calisthenics & Core`) + custom template builder and post-workout template sync.
  - Set types: Warm-up (`W`), Working (`1, 2, ...`), Dropset (`D`), Failure (`F`).
  - Effort tracking in **RPE (6–10)** or **RIR (0–4+)** with bidirectional conversion.
  - **Warm-up-independent Previous pairing**: Working sets match prior working sets regardless of warm-up set count, with 1-tap copy and instant fill.
  - Czech mobile keyboard friendly: accepts both `,` and `.` decimals in `inputMode="decimal"`.
  - Supersets, workout/exercise notes, and timestamp-based Rest Timer with optional Screen Wake Lock & completion chime.
- **Progress Charts & PR Engine**: Automatic PR detection (skipping warm-ups, lower-is-better for assisted bodyweight, no meaningless Epley 1RM for bodyweight/duration exercises).
- **Backup & Arrow Migration**: 1-tap Web Share / download JSON backup, CSV export, and smart CSV/Arrow importer with column mapping and AI screenshot extraction prompt.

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

## Static Deployment

Build outputs a pure static SPA in `dist/`:
- **Vercel**: included `vercel.json` handles SPA routing.
- **Cloudflare Pages / Netlify**: included `public/_redirects` handles SPA routing.
