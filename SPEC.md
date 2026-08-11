# Ledgerline — SPEC

## What it is

Ledgerline is a **local-first bank-statement analyzer** that runs entirely in the
browser. You export CSV statements from any bank, drop them into Ledgerline, and it:

1. auto-detects the CSV format (delimiter, header row, date format, amount convention),
2. normalizes and de-duplicates transactions across overlapping exports,
3. categorizes transactions with a transparent, user-editable rules engine,
4. shows spending insights (monthly cash flow, category breakdown, top merchants).

No server, no account, no data ever leaves the machine. State persists in
`localStorage` and can be exported/imported as a JSON snapshot.

## Who it's for

People who want to understand their spending but refuse to hand bank credentials to
aggregator services (Mint, YNAB-linked, Plaid-based apps). Also anyone whose bank
isn't supported by aggregators — CSV export is the universal fallback every bank has.

## The problem it solves

Bank CSV exports are nearly useless raw: formats differ per bank (delimiter, date
order, debit/credit conventions, separate vs. signed amount columns), re-exports
overlap and duplicate, and there's no categorization. Doing this in a spreadsheet is
tedious and error-prone every single month. Ledgerline turns "a folder of messy CSVs"
into a categorized, queryable ledger in seconds, repeatably.

## Core features

### Must-have

- **CSV import with format inference**: detect delimiter (`,` `;` `\t` `|`),
  header row, date column + format (DMY/MDY/YMD, textual months), description column,
  and amount convention (single signed column, or separate debit/credit columns).
  User can override the inferred column mapping before confirming.
- **Deduplication**: importing overlapping exports never creates duplicates.
  Stable content hash of (date, amount, normalized description).
- **Rules engine**: ordered rules `if description/amount matches → category`.
  Match types: contains / starts-with / exact / regex, optional amount bounds.
  Re-running rules re-categorizes only transactions the user hasn't manually
  overridden. Sensible starter rule set shipped by default.
- **Manual categorization**: per-transaction category override that rules never
  clobber.
- **Transactions view**: sortable/filterable table (text search, category, month),
  inline category editing, bulk "create rule from this transaction".
- **Dashboard**: monthly income vs. spend bar chart, category breakdown for a
  selected month, top merchants. Hand-rolled SVG — no chart library.
- **Persistence**: everything survives reload (`localStorage`, versioned schema).
- **Data portability**: export full state to JSON; import it back. Delete-all with
  confirmation.

### Nice-to-have

- Multi-account tagging (label each import, filter by account).
- Month-over-month category trend sparklines.
- Budget targets per category with over/under indicator.
- CSV export of the categorized ledger.
- Demo dataset loadable with one click (for trying the app without real data).

## Tech stack (and why)

- **Vite + React 19 + TypeScript** — fast dev loop, typed end-to-end; SPA is the
  right shape (no backend by design).
- **Vitest + Testing Library** — same toolchain as Vite; the core logic
  (parsing/inference/dedupe/rules/aggregation) is pure functions and heavily tested.
- **ESLint (flat config) + Prettier** — standard hygiene.
- **No runtime dependencies beyond React.** CSV parsing, charts, and storage are
  hand-written: the CSV dialect handling _is_ the product's core competency, and a
  generic parser wouldn't do format inference anyway. Charts are simple enough that
  SVG beats a 300 kB chart lib. Logged in NOTES.md.
- **GitHub Actions CI** — lint, typecheck, test, build on push/PR.

## Definition of done

Checkable, specific:

1. `npm ci && npm run lint && npm run typecheck && npm test && npm run build` all
   pass clean from a fresh clone.
2. Importing each of the four fixture CSVs (US-style comma, EU-style semicolon with
   `1.234,56` amounts, debit/credit two-column, tab-separated no-header) produces
   correctly parsed transactions — verified by automated tests, not by hand.
3. Importing the same file twice results in zero new transactions (test-covered).
4. A rule created in the UI immediately categorizes matching uncategorized
   transactions, and never overwrites a manual override (test-covered at the engine
   level, wired in the UI).
5. The dashboard renders monthly totals and category breakdown that agree with the
   aggregation functions' test expectations.
6. Full state export → wipe → import round-trips losslessly.
7. Every interactive control is keyboard-reachable with a visible focus state; the
   app is usable at 375 px width; empty/error/loading states exist for import,
   transactions, and dashboard.
8. No console errors during a normal session (import → categorize → browse →
   export).
9. README setup instructions work on a clean machine (node ≥ 20 only prerequisite).

## Tier 2 (added after the core definition of done was met)

- **Live rule preview**: while composing a rule, show how many existing
  transactions it would match, before saving. Prevents both dead rules and
  overly-greedy patterns.
- **Self-transfer detection**: find likely transfer pairs (equal and opposite
  amounts on different accounts within a few days) and offer one-click
  categorization as Transfers. The dashboard excludes the Transfers category from
  income/spending/net, since money moved between your own accounts is neither.
- **Dark mode**: follow `prefers-color-scheme` with a palette tuned for the same
  ledger identity.

Tier 2 definition of done: each feature test-covered at the logic level, the
transfer exclusion reflected in dashboard tests, and the full pipeline
(lint/format/typecheck/test/build/e2e) still green.

## Tier 3 (added after tier 2 was met)

- **Multi-file import queue**: drop several CSVs at once; each is reviewed in
  turn with its own inferred mapping, with per-file skip. Unparseable files are
  reported without blocking the rest of the batch.
- **Inline flows replace `window.prompt`**: "Make rule" jumps to the Rules tab
  with the form prefilled from the transaction; "New category…" becomes an
  inline text input in the table row.
- **Column sorting** on the transactions table (date, description, category,
  amount) with `aria-sort` — closing a gap against the original must-have
  wording ("sortable/filterable").

Tier 3 definition of done: integration tests cover the multi-file queue
(including skip), the prefilled rule flow, the inline category input, and
sorting; pipeline green.

## Alternatives considered and rejected

1. **Flaky-test detective (parses JUnit XML across CI runs, ranks flaky tests)** —
   genuinely useful, but hard to demo or verify without a real CI history to feed
   it; value depends entirely on data I can't generate honestly.
2. **Freelancer invoice generator with PDF export** — useful, but the hard part is
   PDF rendering, which forces a heavyweight dependency and yields little
   interesting testable logic; the rest is a form.
3. **Spaced-repetition flashcards from Markdown notes** — decent, but the space is
   crowded (Anki, Mochi, dozens of clones) and the core algorithm (SM-2) is a
   solved snippet; too close to a tutorial project.
