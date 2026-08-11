# NOTES — architecture, decisions, limitations

## Architecture

```
src/
  lib/            pure logic, zero React — everything here is unit-tested
    csv/
      parse.ts    RFC 4180-ish parser + delimiter sniffing
      dates.ts    date-order inference (DMY/MDY/YMD, textual months) + parsing
      amounts.ts  decimal-style inference (1,234.56 vs 1.234,56) + parsing to cents
      infer.ts    column-mapping proposal (date/description/amount columns,
                  signed vs debit/credit convention, header detection)
      fixtures.ts realistic bank-export samples used by tests and the demo button
    importer.ts   rows → normalized transactions, FNV-1a content hashing, dedupe merge
    rules.ts      ordered first-match-wins rule engine + starter rule set
    aggregate.ts  monthly totals, category breakdown, merchants, trends, formatting
    exportCsv.ts  categorized ledger → CSV
    storage.ts    versioned localStorage persistence + structural validation
  state/
    useAppState.ts  single state hook: owns AppState, persists on change,
                    exposes all mutations as actions
  components/     one panel per tab; App.tsx holds tab state and notices
scripts/
  e2e-smoke.mjs   real-browser smoke run (Playwright), writes screenshots
  make-assets.mjs regenerates committed brand assets (icons, OG card) from
                  public/favicon.svg — run via `npm run assets`
```

Key decisions:

- **Amounts are integer cents everywhere.** Floating-point money is how you get
  `0.1 + 0.2` bugs in a finance tool. Parsing converts to cents at the boundary;
  formatting converts back only for display/export.
- **Transaction identity is a content hash** (FNV-1a 64 over
  `date|amount|normalized-description|occurrence`). This makes dedupe order-independent
  and stable across re-exports. The occurrence counter keeps two genuinely identical
  rows in one file distinct while keeping re-imports idempotent.
- **Rules recompute from scratch on every change** rather than patching
  incrementally. `applyRules` is O(transactions × rules) but pure and trivially
  correct: editing/deleting/reordering rules always yields the same result as a
  fresh run. Manual categorizations (`categorySource: 'manual'`) are excluded, so
  they can never be clobbered — enforced by the engine, not UI discipline.
- **State is a single object persisted wholesale** to one localStorage key with a
  schema version. Corrupt stored data is surfaced with a banner and left in place
  (persistence is disabled) until the user explicitly resets — never silently
  overwritten.
- **Budgets were added as an optional field** on the v1 schema; the validator
  defaults them to `{}` so pre-budget exports still restore. A real version bump
  is only needed for breaking shape changes.
- **Charts are hand-rolled SVG.** The two charts (grouped bars, bar lists with
  sparklines) are ~100 lines total; a chart library would add hundreds of kB for
  no benefit and complicate the accessible labels.

## Dependency justification

Runtime:

- `react`, `react-dom` — the UI framework.
- `@fontsource/marcellus` — the display face (an engraved-roman in the lettering
  tradition of banknotes and bank facades) bundled at build time and served from
  our own origin, so the app stays fully offline-capable; no runtime font CDN.
  One weight, ~25 kB woff2.

Dev:

- `vite`, `@vitejs/plugin-react`, `typescript` — build toolchain.
- `vitest`, `@testing-library/react`, `@testing-library/user-event`,
  `@testing-library/jest-dom`, `jsdom` — unit and integration tests.
- `eslint` + `typescript-eslint` + `eslint-plugin-react-hooks` +
  `eslint-plugin-react-refresh` + `@eslint/js` + `globals`, `prettier` — lint and
  format.
- `playwright` — real-browser smoke test (`npm run e2e`) and brand-asset
  generation (`npm run assets`). Not part of `npm test` or CI (browser download
  is heavyweight); it exists to verify the "no console errors in a real
  session" requirement and to produce screenshots for review.
- `vite-plugin-pwa` — generates the web app manifest and a precaching service
  worker at build time. Offline capability is the product promise ("your
  statements, your machine") made literal: after one visit the app works with
  no network at all. Hand-rolling a service worker against hashed Vite asset
  names would be brittle; Workbox's `generateSW` is the boring, correct choice.
- Deliberately **no** CSV library (format inference is the core feature and needs
  a bespoke parser anyway), no chart library, no state-management library (one
  hook suffices), no router (five tabs, in-page state).

## Tier 2 decisions

- **Live rule preview** reuses `ruleMatches` directly in the Rules form — no new
  engine surface, so the preview can never disagree with the real behavior.
- **Transfer detection** (`transfers.ts`) pairs equal-and-opposite amounts on
  different accounts within 3 days, greedily, skipping anything already
  categorized as Transfers. It only _suggests_; the user confirms with one click,
  which applies a manual categorization (so rules never undo it). The dashboard
  excludes the Transfers category from income/spending/net — money moved between
  your own accounts is neither — and says so when the exclusion is active.
- **Dark mode** follows `prefers-color-scheme` only; a manual toggle would need a
  persisted preference and didn't earn its complexity yet. Element-level dark
  overrides live at the end of the stylesheet so they beat base rules at equal
  specificity (that ordering bug was caught by screenshot review, not tests).

## Tier 3 decisions

- **Multi-file queue** stages files sequentially rather than merging blind:
  every file gets its own inferred mapping and human review, because two exports
  from different banks in one drop is the _normal_ case, not the edge case.
- **"Make rule" seeds the existing Rules form** instead of opening a dialog —
  one form to maintain, and the live match preview immediately shows what the
  seeded pattern would do.
- **Sorting** is client-side on the filtered set with a stable id tiebreaker,
  ascending/descending toggled per column, communicated via `aria-sort`.

## Production hardening

- **Visual identity** is built on physical ledger paper: Marcellus (an
  engraved-roman face) for headings, tabular monospace for figures, a double
  red margin rule on every sheet, and a full-bleed bottle-green header band
  carrying a guilloché texture (the woven line pattern engraved on banknotes,
  done as a 700-byte inline SVG tile at 5% opacity). Header controls (month
  select, search, filters) sit on the band; on the dashboard the totals strip
  straddles the band edge like a summary slip laid on a desk.
- **PWA / offline**: `vite-plugin-pwa` precaches the full build (~250 kB
  including fonts) with auto-updating registration. Installable via the
  manifest; icons generated from `public/favicon.svg` by `npm run assets`.
- **SEO / sharing**: full meta set in `index.html` (description, theme-color
  per color scheme, Open Graph, Twitter card) plus `robots.txt`. The OG card
  (`public/og.png`) is rendered from a branded HTML template by the assets
  script. Caveat: `og:image` is a relative URL because the app has no canonical
  domain yet; some crawlers require an absolute URL, so set one (and a
  `rel=canonical`) when deploying to a real host.
- **Resilience**: a top-level React error boundary catches render crashes and
  shows a recovery screen that reassures the user their data (in localStorage)
  is untouched. `document.title` tracks the active tab; a skip-to-content link
  precedes the tab bar.
- **Deliberately absent**: analytics or any third-party requests (the entire
  point of the product), and a strict CSP meta tag (the app uses inline style
  attributes for chart geometry; a real CSP belongs in HTTP headers at the
  host, where `style-src 'unsafe-inline'` can be scoped properly).
- Security headers (CSP, HSTS, X-Content-Type-Options) are host configuration;
  document them in the deploy target rather than faking them in HTML.

## Known limitations

- **localStorage caps (~5 MB)** bound the ledger to roughly 10–20k transactions.
  Fine for years of personal data; IndexedDB would remove the cap and is the first
  thing to do if this grows.
- **Ambiguous dates** (e.g. every row like `01/02/2024`) default to DMY; the
  import review screen makes the guess visible and overridable, but a user who
  doesn't check could get swapped day/month. A "confidence" warning would help.
- **Dedupe hashes date+amount+description**, so if a bank export truncates
  descriptions differently between exports, the same transaction can appear twice.
  The alternative (fuzzy matching) risks silently merging distinct transactions —
  false duplicates felt worse than rare double-imports, which can be spotted and
  deleted by re-import after a wipe.
- **Single currency assumption.** Amounts are parsed numerically; a EUR and a USD
  account imported together will sum meaninglessly. Multi-currency needs a
  currency field per account and per-currency dashboards.
- **`window.confirm` for destructive confirmations** (delete everything, restore
  over existing data, reset corrupt storage). Native confirms are keyboard
  accessible and unfakeable, but a styled dialog would match the rest of the UI.
  The former `prompt`-based flows (make rule, new category) were replaced with
  inline UI in tier 3.
- **No transaction deletion/editing** beyond category. By design (the ledger
  mirrors the bank), but a "hide transfer pairs" feature would improve the
  spending numbers for people who move money between own accounts.

## What I'd do with more time

1. IndexedDB storage with migration from localStorage.
2. Styled dialog components replacing the remaining `window.confirm` calls.
3. OFX/QIF import for banks whose CSV is truly broken.
4. Playwright suite in CI with a cached browser layer.
5. A canonical domain, at which point: absolute `og:image` URL,
   `rel=canonical`, a sitemap, and host-level security headers.
6. Update-available toast when the service worker fetches a new version
   (currently it auto-updates on next load).
