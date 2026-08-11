# Ledgerline

A **local-first bank statement analyzer** that runs entirely in your browser. Import
CSV exports from any bank, auto-detect their format, de-duplicate overlapping
exports, categorize transactions with an editable rules engine, and see spending
insights. No server, no account — your financial data never leaves your machine.

See [SPEC.md](./SPEC.md) for the full product spec and
[NOTES.md](./NOTES.md) for architecture notes.

## Requirements

- Node.js ≥ 20 (22 recommended)

## Setup

```bash
git clone <this-repo>
cd ledgerline
npm ci
npm run dev        # start dev server at http://localhost:5173
```

## Scripts

| Command                | What it does                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload                                                                        |
| `npm run build`        | Typecheck + production build to dist/                                                             |
| `npm run preview`      | Serve the production build locally                                                                |
| `npm test`             | Run the test suite once                                                                           |
| `npm run test:watch`   | Run tests in watch mode                                                                           |
| `npm run lint`         | ESLint                                                                                            |
| `npm run typecheck`    | TypeScript, no emit                                                                               |
| `npm run format`       | Prettier, write                                                                                   |
| `npm run format:check` | Prettier, check only                                                                              |
| `npm run e2e`          | Real-browser smoke test (needs `npx playwright install chromium` once; run `npm run build` first) |
| `npm run assets`       | Regenerate committed brand assets (PWA icons, OG card) from `public/favicon.svg`                  |

## Using the app

1. Export a statement from your bank as CSV.
2. Drag the file onto the import area (or click to pick it). Ledgerline infers the
   delimiter, header row, date format, and amount convention; review the mapping and
   confirm.
3. Transactions are de-duplicated automatically — re-importing an overlapping export
   adds nothing twice.
4. Categorize via rules (Rules tab) or per-transaction overrides. Overrides always
   win and are never clobbered by rules.
5. Browse insights on the Dashboard; back up or move your data with Export/Import
   JSON in Settings.

All data is stored in your browser's `localStorage` under the `ledgerline/*` keys.

## Production notes

The build ships as an installable PWA: a service worker precaches the app (fonts
included), so after one visit Ledgerline works fully offline — fitting, for an
app whose promise is that nothing ever leaves your machine. `index.html` carries
the full SEO/social meta set; see the "Production hardening" section of
[NOTES.md](./NOTES.md) for what to configure at the hosting layer (canonical
URL, absolute `og:image`, security headers).
