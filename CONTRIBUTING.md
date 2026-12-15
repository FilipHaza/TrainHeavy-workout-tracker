# Contributing to TrainHeavy

Thank you for your interest in contributing to **TrainHeavy**!

## Development Setup

```bash
git clone https://github.com/FilipHaza/TrainHeavy-workout-tracker.git
cd TrainHeavy-workout-tracker
npm install
npm run dev
```

## Before Opening a Pull Request

Please make sure all checks pass locally:

```bash
npm run typecheck
npm run test
npm run build
```

## Guidelines

- Keep domain logic pure and unit-tested under `src/domain/`.
- Preserve offline-first behavior (IndexedDB via Dexie.js) and mobile-first ergonomics (16px inputs on touch devices, `44px+` touch targets).
- Never commit `.env` files, API keys, or personal data.
