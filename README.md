# F1 quiz, v1 core (knowledgebase only)

Plain TypeScript game core. No UI yet, no npm packages needed.

- `src/data/bank.json`: 165 prompts built from the uploaded knowledgebase. Race-winner prompts are left out for v1.
- `scripts/build-bank.ts`: rebuilds the bank from `../data/kb_tables.json`. Run `npm run build:bank`.
- `src/matcher.ts`: accepts exact aliases, surnames where unambiguous, and one-letter typos for names of 6+ letters.
- `src/session.ts`: scores each answer once, closes single-answer prompts.
- `src/daily.ts`: same date gives the same 7 prompts for everyone, max 2 per prompt type.
- `src/rarity.ts`: fewer titles or rarer answers score more (1 to 3 points).
- `tests/game.test.ts`: 12 tests, all passing. Run `npm test` (Node 22+).

## Step 2 additions
- `src/timer.ts`: 25 second countdown per prompt.
- `src/game.ts`: runs one day's prompts, with timeouts and skips.
- `src/storage.ts`: saves each day's record to localStorage, under `f1quiz:daily:<date>`.
- `index.html`, `src/main.ts`: unstyled, mobile-friendly layout. No design applied yet.
- `vite.config.ts`: relative base path, so it works on GitHub Pages.

Run: `npm install`, then `npm test`, `npx vite build` (or `npx vite` for a dev server).
