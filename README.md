# PolyIntel

**A local financial intelligence workstation for investigating unusual market moves across US rates, the euro, Indian index funds and crypto.**

PolyIntel starts with a price change, not a narrative. It places the release calendar on the same timeline, shows which releases could explain the move, checks whether the move is statistically unusual, compares it with aligned peer windows, and keeps every number traceable to a versioned source row. The interface is deliberately restrained: teal and slate, dense tables and native SVG charts, with no generative text between the analyst and the evidence.

![Market forensics workspace — US CPI, 10 November 2022](docs/screenshots/forensics.png)

<p>
  <img src="docs/screenshots/briefing.png" alt="Event briefing with hypothetical portfolio impact" width="49%">
  <img src="docs/screenshots/events.png" alt="Searchable event catalog with linked exposures" width="49%">
</p>
<p>
  <img src="docs/screenshots/forensics-mobile.png" alt="Forensics workspace on a phone — Bitcoin halving" width="300">
</p>

## Product purpose

Most retail "AI market analysis" tools produce confident prose over weak data. PolyIntel takes the opposite position: a move is interesting only if its size is unusual for that instrument, and a release is evidence only if its documented publication time is compatible with the observation window. Everything else is labelled as unknown or uncertain.

The product supports four linked workflows:

1. **Forensics** — the primary workspace. Choose any of 14 instruments, set a replay cursor, and inspect the latest completed move, its rarity rank, the releases inside or near the sampling interval, a paired-change comparison against another instrument, historical analogues, recent unusual moves and the full cross-asset table.
2. **Briefing** — an event-led view of the same archive. It shows the event, the market reaction table, the evidence trail and a first-order portfolio scenario. Date-only releases keep their uncertainty label and suppress scenario estimates.
3. **Events** — search and filter the reviewed release catalog by category, text or linked exposure. Each row links into Forensics.
4. **Portfolio** — a USD exposure book (bonds by modified duration, foreign cash, Indian funds, crypto) stored in browser local storage. Exports a JSON brief or prints a report.

All views share one evidence layer. There is no separate "insight" engine that writes explanations; every statement is computed from source rows or shown as a labelled editorial question.

### Markets and coverage

The bundled archive was checked on 25 December 2026. It has 20 batches, **6,807 rows**, **18,602 values** and **367 deduplicated releases**, covering 1 January 2022 through 24 December 2026 across **14 series**:

| Market | Series | Source | Sampling clock | Availability |
| --- | --- | --- | --- | --- |
| US nominal rates | 2Y, 5Y, 10Y, 30Y par yields | [US Treasury XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | ~15:20–15:40 New York on Treasury sessions | After 18:30 ET embargo |
| US real rates | 5Y, 10Y real par yields | US Treasury XML | Same as nominal, matched session dates | After 18:30 ET embargo |
| Euro FX | EUR/USD, EUR/GBP, EUR/JPY | [ECB statistics](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) | ~14:00–14:25 Frankfurt on TARGET days | After 16:45 Frankfurt embargo |
| Indian equity funds | UTI Nifty 50, UTI Nifty Next 50, Motilal Oswal Nifty Bank (direct growth NAV) | [MFapi](https://www.mfapi.in/) | 15:00–16:00 IST on Indian sessions | Held until 06:00 IST next day |
| Crypto | BTC/USD, ETH/USD reference price | [Coin Metrics Community](https://community-api.coinmetrics.io/) (CC BY-NC 4.0) | 00:00 UTC observation on day D | Held until 00:00 UTC on D+1 |
| Releases | Fed RSS and press archive, reviewed CPI/India/crypto/geopolitical entries | Federal Reserve, BLS archives, PIB, ECB, others | Publisher's own local clock | Shown only at or before the cursor |

Sources provide reference values only. PolyIntel calculates every change, rank, correlation and scenario. Coverage is selective: there are no stock prices, earnings, intraday quotes, order books or general news wires. The BLS feed refused automated access, so seven CPI releases are individually verified archive entries rather than a live feed.

## Architecture

PolyIntel is a Next.js App Router application with server components doing all data selection and native SVG charts on the client. There is no backend service, external database daemon, API key or runtime network access. Node's built-in `node:sqlite` stores immutable publications locally; the checked-in JSON archive is both the initial seed and the offline fallback.

```text
providers (Treasury, ECB, MFapi, Coin Metrics, Fed)
        │  fixed HTTPS endpoints, size caps, retries
        ▼
jobs/sources.ts + jobs/assets.ts   validate → normalise batches
        │
        ▼
jobs/store.ts   SQLite WAL: immutable content-addressed batches,
        │       publication manifests, check history
        ├──────────────► data/history.json  (bundled fallback + seed)
        ▼
src/read.ts     latest publication, or the manifest available before a capture time
        │
        ▼
src/replay.ts   project(data, cursor) → only rows/releases at or before the cursor
        │
        ├─► app/investigate/page.tsx ──► components/Workspace.tsx
        └─► app/page.tsx ─────────────► components/Desk.tsx
```

| Module | Responsibility |
| --- | --- |
| [`src/model.ts`](src/model.ts) | Series catalog, fund identities, time-zone helpers, shared event clock |
| [`src/time.ts`](src/time.ts) | DST-safe local-to-UTC conversion, sampling windows, embargoes |
| [`src/analysis.ts`](src/analysis.ts) | Market calendars, changes, event reactions, rarity, scenario impact, book validation |
| [`src/forensics.ts`](src/forensics.ts) | Prefix-only anomaly scan, paired-window regression, analogues, release timing evidence |
| [`src/replay.ts`](src/replay.ts) | Validated cursor, point-in-time projection, health and missing-data flags |
| [`src/read.ts`](src/read.ts) | SQLite / bundled-archive selection, strict capture lookup, event merge |
| [`src/relevance.ts`](src/relevance.ts) | Transparent editorial channel mapping; independent of observed returns |
| [`src/catalog.ts`](src/catalog.ts) | Reviewed event additions with verified times and URLs |
| [`jobs/sources.ts`](jobs/sources.ts) · [`jobs/assets.ts`](jobs/assets.ts) | Provider adapters, schema checks, revision and gap detection |
| [`jobs/store.ts`](jobs/store.ts) | Content-addressed batches, manifests, history, observations view |
| [`jobs/sync.ts`](jobs/sync.ts) · [`jobs/check-fx.ts`](jobs/check-fx.ts) | Refresh orchestration and independent ECB XML reconciliation |
| [`jobs/evaluate.ts`](jobs/evaluate.ts) · [`jobs/benchmark.ts`](jobs/benchmark.ts) | Detector evaluation and reproducible measurements |
| [`components/`](components) | Workspace, chart, timeline, comparison, briefing, portfolio, shared formatting |

### Key design decisions

- **Evidence integrity over explanation.** No LLM-generated text in the product. Every finding exposes its source batch URL, formula, inputs and limits. Explanations such as "Inside interval" or "After interval" are deterministic tests of documented publication times against declared sampling windows.
- **Point-in-time projection is the trust boundary.** `src/replay.ts` is the only path from server data to the workspace. It slices rows and releases at the cursor, computes a content revision, and never sends raw batches or future events to the client. Tests inject future canaries (changed prices and titles after the cursor) and require the serialized projection to stay byte-identical.
- **Two replay modes, clearly labelled.** *Historical reconstruction* slices the current archive and may include later revisions. *Captured history* serves only the publication that was saved at or before the cursor, selected from the SQLite check history. The app says explicitly when no capture exists.
- **Prefix-only anomaly baseline.** A change is ranked only against the preceding 120 expected intervals, with at least 100 valid changes required. Future observations, later revisions and multi-session gaps cannot enter the baseline. Ties count against detection. Floors avoid flagging tiny moves in low-volatility series: 5 bp for yields, 0.50% for FX, 1% for Indian funds and 3% for crypto.
- **Each market keeps its own clock.** A US release at 08:30 ET maps to that day's Treasury move; the same release at 13:30 UTC falls after the ECB sample and maps to the next FX move. Indian NAVs publish after the close and crypto rows are 00:00 UTC observations held for one day. The timeline shows local publication clocks, not a single exchange time zone.
- **Immutable data, graceful degradation.** Batches and publication manifests are content-addressed and never overwritten. An unchanged fetch reuses its version; a failed source keeps its last good batch while independent sources advance. If SQLite is unreadable or absent, the app serves the bundled archive and shows the offline state.
- **Server-rendered evidence, client interactivity.** The URL carries the whole selection (`/investigate?day=…&time=…&symbol=…&peer=…&event=…&mode=captured`), so links reproduce the same evidence and browser back/forward work. The workspace recomputes analysis in the browser from the projected rows; no hidden server state exists.
- **Visual discipline.** Teal `#006c70` accent, amber `#815300` for unusual or uncertain states, green/red for direction, slate text. No purple tokens exist in the stylesheet or icon. Layout is responsive from 360 px to desktop, with keyboard chart inspection, focus-visible outlines, native dialogs and a skip link.
- **Scope cuts.** The retired prediction-market routes, betting logic and Express backend were removed before this build. The separate Markets tab was removed during this audit because Forensics already provides a date cursor, instrument switching, chart periods and source-linked rows; the old tab duplicated it with fewer capabilities.

## Financial methods

| Measure | Method | Important limits |
| --- | --- | --- |
| Change | Yield levels: simple difference in basis points. FX, Indian NAV and crypto: simple percentage return | Daily reference values, not intraday high/low or execution prices |
| Event reaction | Find the first sample after the documented release time; if the release lies inside the declared sampling window, return no move (ambiguous) | Unknown publication time returns no move. Windows are declared estimates, not provider timestamps |
| Sampling window | US 15:20–15:40 ET; FX 14:00–14:25 Frankfurt; India 15:00–16:00 IST; crypto single instant 00:00 UTC | Early-close days use a short approximation; exact provider snapshots are not public |
| Rarity | Count preceding 120 expected intervals with absolute change at least as large (ties count), require 100 valid changes, flag when count/n ≤ 2% and the change clears the market floor | Measures unusualness, not newsworthiness or cause |
| Paired comparison | Changes with identical start and end session dates; exclude the focal day; OLS slope/intercept and Pearson correlation over two non-overlapping windows of 60 common dates; residual vs fitted line | Shared calendars, asynchronous samples and common factors can drive co-movement. At least 40 pairs and variation in both series required |
| Historical analogues | Earlier same-sign changes closest in absolute size, with release counts using the same timing test | Similar size alone says nothing about cause |
| Portfolio scenario | Bond: `−USD × modified duration × yield change (bp) / 10,000`. EUR cash: EUR/USD return. GBP/JPY cash: same-date EUR/USD ÷ EUR cross ratio. Indian/crypto: USD value × percentage move. USD cash: 0 | First-order approximation; excludes convexity, carry, spreads, hedges, costs. Any missing leg suppresses the net total. Half/reverse scale contributions, not the book |
| Evidence timing | Publication timestamp compared with the start and end sampling windows: inside, after, before, boundary/uncertain, or time unknown | Bracketing establishes compatibility only; it never proves causation |

The scenario engine is illustrative. It replays asynchronous daily moves on entered USD values and does not claim historical account performance.

## Engineering challenges and fixes

1. **Crypto observation versus publication alignment (fixed in this audit).** Coin Metrics timestamps each daily `PriceUSD` at 00:00 UTC on day D. The engine labels a row by that observation day and holds it until the next UTC midnight for replay safety, but the evidence window was still computed from D+1. This shifted crypto release timing by one day: the Bitcoin halving at 00:09 UTC on 20 April was matched to the move ending 20 April, which actually sampled nine minutes *before* the event. `sampleWindow` now uses the 00:00 UTC observation instant, so the halving maps to the 20 → 21 April change (+0.093%), and the timeline shows the start sample at 20 April 00:00 UTC. The earlier test passed only because it passed a plain move without a series key to `evidence()`, silently using the US sampling window; the test now passes the real BTC finding.
2. **Replay must not leak the future.** Projection is tested with canaries that alter every row and release after the cursor. The serialized projection must remain identical. Strict capture is tested across two SQLite publications with different contents, and the page explicitly reports when no capture exists.
3. **Calendars and clocks differ by market.** US, Frankfurt and Mumbai have different DST weeks and holidays; crypto trades continuously. Exchange exceptions are listed per year, unknown weekday gaps suppress a return instead of silently spanning multiple sessions, and release clocks are rendered in the publisher's zone.
4. **Ingestion rejects plausible-looking bad data.** Adapters validate required columns, currency direction/status, XML entity restrictions, scheme code/ISIN/plan name, positive prices, conflicting duplicates, session gaps and truncation. Retries are bounded, `Retry-After` is respected, oversized downloads are refused, and a failed source never removes a previously published observation.
5. **A partial outage must not change the briefing.** Tests publish a degraded check with a source error and assert that the desk revision and values stay unchanged, then restore the error-free state.
6. **Performance.** Intl formatters are cached instead of rebuilt on every render, sparkline indexing is linear, and the anomaly scan is measured. The workspace still computes `scanAll` in the browser (~80 ms for all 14 series on an Apple M1) and ships a few hundred KiB of decompressed HTML/RSC per workspace route. That is acceptable for a local analyst tool but is the first target for further optimisation.
7. **Product surface consolidation.** Briefing, Events and Portfolio remain because each owns a distinct workflow: event-led evidence, catalog search, and saved exposure modelling. The duplicate Markets tab was removed; date-driven exploration now always goes through Forensics.

## Verification

```sh
npm run typecheck   # strict TypeScript, no unused locals or parameters checked separately
npm test            # 36 unit and integration tests, no network
npm run build       # production build
npm run evaluate    # deterministic detector evaluation, rewrites docs/evaluation.md
```

The test suite is organised by risk:

| Area | File | Examples |
| --- | --- | --- |
| Financial calculations | [`tests/analysis.test.ts`](tests/analysis.test.ts) | Market floors and the 2% rule, tie handling, basis-point vs return arithmetic, ambiguous event windows, EUR crosses through USD/GBP/JPY, India and crypto positions, half/reverse scaling, book validation, market deadlines |
| Anomaly detection and evidence | [`tests/forensics.test.ts`](tests/forensics.test.ts) | Prefix-only baseline, session-gap slots, paired-window regression, analogues, US/India/crypto release timing, date-only releases, future canaries, strict capture across revisions |
| Data ingestion | [`tests/ingestion.test.ts`](tests/ingestion.test.ts) | FX currency/status validation, Treasury negative yields and unsafe XML, RSS clocks, retry and cooldown rules, oversized payloads, immutable publications, fund NAV validation, crypto observation dates, asset alignment and holes |
| Historical fixture | [`tests/history.test.ts`](tests/history.test.ts) | Unique consecutive sessions, CPI arithmetic, rarity, scenario arithmetic, editorial channel independence |
| Recovery and capture | [`tests/recovery.test.ts`](tests/recovery.test.ts) | Clean offline boot, partial outage with unchanged briefing, captured replay availability window |
| End-to-end workflow | [`tests/browser.mjs`](tests/browser.mjs) | Real Chrome against the production server: security headers, responsive layout, scenario editing and persistence, JSON export, events, Forensics handoff, keyboard chart inspection, US/India/crypto guided cases, captured-mode refusal, console-error check |

Detector evaluation ([docs/evaluation.md](docs/evaluation.md)): on the 2024–25 holdout, **7,465** eligible changes produced **152 flags (2.04%)** across 85 dates, 0–30 flags per month with a median of 5.5. All 7,465 scores matched a slower prefix-only recomputation. This checks implementation consistency and alert volume; the archive has no ground-truth catalyst labels, so it cannot establish causal accuracy.

Browser checks use `playwright-core` with the locally installed Google Chrome. Start the production server first, then run:

```sh
npm start -- --hostname 127.0.0.1 --port 3111
TEST_URL=http://127.0.0.1:3111 npm run test:browser
```

Screenshots in this README are generated from the running app with `TEST_URL=… npm run screenshots`; verification screenshots are written to `.local/` (ignored by Git).

## Benchmarks

Measured on 25 December 2026, Node v26.13.0, Apple M1 (darwin arm64), against the bundled snapshot (local SQLite publication). Full method and reproducibility notes: [docs/benchmarks.md](docs/benchmarks.md). Reproduce with `npm run build && npm run benchmark`.

| Operation | Median |
| --- | ---: |
| Build 14 aligned markets from raw batches (`history`) | 2.74 ms |
| Detect changes and rarity across all series (`scanAll`) | 79.6 ms |
| Compare 120 paired dates (`compare`) | 0.49 ms |
| Historical analogues (`analogues`) | 0.04 ms |
| Nearby release timing (`evidence`) | 0.06 ms |
| Recompute 1,000 holdout scores from prefixes | 498 ms |
| Project a replay cursor (`project`) | 4.84 ms |
| Read the active snapshot (`readDesk`) | 6.57 ms |
| `GET /investigate` — US CPI workspace | 44.6 ms · 239 KiB |
| `GET /investigate` — crypto halving workspace | 78.7 ms · 513 KiB |
| `GET /?view=Briefing` | 60.0 ms · 723 KiB |

HTTP numbers are single-request loopback medians against the production build; body sizes are decompressed. They are not a concurrent load test.

## Setup

Requirements: Node.js 22.14 or newer with built-in `node:sqlite` (verified on Node 26.13.0), npm, and a local checkout. No API keys, accounts, environment variables or database daemon are needed. The app runs offline after dependencies are installed.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open <http://127.0.0.1:3000>. For a production build:

```sh
npm run build
npm start -- --hostname 127.0.0.1 --port 3000
```

Useful commands:

| Command | Effect |
| --- | --- |
| `npm run sync` | Create or update `.local/polyintel.sqlite` from the archive: current year, missing/failed years, Fed releases, Indian NAVs and crypto prices |
| `npm run sync -- --full` | Reconcile every year back to 2022 (use periodically and after year-end) |
| `npm run sync -- --full --seed` | Also replace `data/history.json` after a successful refresh; review the diff before committing |
| `npm run watch:feeds` | Run a sync immediately, then every six hours while active (start only one watcher) |
| `npm run check:fx` | Reconcile archived FX values against the independent ECB XML archive (optional local XML path after `--`) |
| `npm run test:browser` | End-to-end checks against a running server; set `TEST_URL` for another port |
| `npm run screenshots` | Rewrite `docs/screenshots/` from the running server |
| `npm run benchmark` | Measure the active snapshot and production routes; rewrite `docs/benchmarks.md` |

The web server never starts an importer. After a sync, reload the page; the next request reads the latest publication.

### Guided cases

- [US CPI, 10 November 2022](http://127.0.0.1:3000/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR) — 10Y yield fell 30 bp; CPI at 08:30 ET is inside the Treasury window; the same-date ECB reference preceded the release.
- [India RBI summary, 6 June 2025](http://127.0.0.1:3000/investigate?day=2025-06-06&time=23:59&symbol=BANK&peer=NIFTY50&event=india-repo) — the 16:48 IST summary followed the 15:00–16:00 IST NAV window.
- [Bitcoin halving, 21 April 2024](http://127.0.0.1:3000/investigate?day=2024-04-21&time=23:59&symbol=BTC&peer=ETH&event=btc-halving) — the halving at 00:09 UTC on 20 April falls after the 20 April 00:00 UTC fix, so it sits inside the 20 → 21 April change.

### Deployment notes

PolyIntel is designed as a single-user local or private-network service.

- Run `npm ci`, then `npm run build`, then `npm start -- --hostname 127.0.0.1 --port 3000` under a process supervisor. Put a TLS reverse proxy in front if other machines need access.
- No environment variables are required. Optional script variables: `TEST_URL`, `BENCH_PORT`, `BENCH_HTTP=0`.
- Persistent state is `.local/polyintel.sqlite` (local publications) and `data/history.json` (bundled archive). Back up the database with `sqlite3 .local/polyintel.sqlite ".backup 'polyintel-backup.sqlite'"`.
- Schedule `npm run sync` (or run `npm run watch:feeds`) separately from the web process. A one-shot sync exits nonzero on partial failure; each failed source keeps its previous batch.
- Security headers (CSP, frame denial, nosniff, referrer and permissions policy) are set in [`next.config.mjs`](next.config.mjs). The app has no authentication, write API or user accounts; do not expose it publicly without an access proxy.
- No container image or hosted deployment configuration is included; the build output is a standard Next.js server.

## Operations and data recovery

- **Storage:** SQLite WAL with content-addressed batch payloads, immutable publication manifests, check history and an `observations` view. Old publications remain available for inspection.
- **Offline fallback:** if `.local/polyintel.sqlite` is missing or unreadable, the app serves `data/history.json` and marks itself offline. A failed sync keeps the last good batch for that source while other sources advance.
- **Health:** the UI warns when the latest check is older than 36 hours, when a source recorded an error, when a market is behind its expected session, or when the archive fallback is active. RSS publication date is shown independently because policy feeds can be quiet for weeks.
- **Validation:** response size caps, fixed HTTPS hosts, schema checks, conflict detection, previous-observation retention, paired session checks for nominal/real curves, complete aligned asset rows, and bounded retries with backoff.
- **Calendar maintenance:** weekday exceptions live in [`src/analysis.ts`](src/analysis.ts) for 2022–2026, and source calendars are approximate for early-close days. Extend them beyond 2026 and check early closes against official schedules (for example the [SIFMA calendar](https://www.sifma.org/resources/general/holiday-schedule)). Unknown weekday gaps suppress calculations.

## Known limitations

- **Selective release catalog.** 367 events cover selected Fed releases, seven US CPI prints, Indian policy events and crypto milestones. It is not a complete news archive; earnings, analyst calls and general wires are absent. BLS CPI entries are manually verified archives because automated access was denied.
- **Daily references only.** No intraday prices, high/low, execution data or order books. Sampling windows are estimates; a release inside a window is deliberately treated as ambiguous.
- **No causal inference.** Bracketing, analogues and paired regressions are descriptive. Residuals and correlations are labelled as such; shared drivers, asynchronous sampling and common calendars remain possible explanations. Scenario output is a first-order illustration, not advice.
- **Crypto lag.** Crypto rows are 00:00 UTC observations held until the next UTC midnight. With Coin Metrics Community's own publication delay, the latest complete crypto session can trail US/India/FX data; the source status reports this.
- **Captured history starts at a saved publication.** With no local database it starts at the bundled snapshot check time; after local syncs it starts at the first saved check. Revision reconstruction from a trader's real-time knowledge is out of scope.
- **Model scope.** Indian equity exposure is represented by three index funds' direct-growth NAVs, not index levels; crypto uses Coin Metrics `PriceUSD`, not a specific exchange. Sector and credit risk are not priced, and USD cash is treated as unchanged in scenarios.
- **Single-user by design.** Holdings stay in browser local storage. There is no authentication, multi-user storage, audit log or server-side persistence of user work.
- **Payload and client compute.** Initial workspace responses are 239–513 KiB decompressed and the anomaly scan runs in the browser (~80 ms on the benchmark machine). This is the main performance constraint for low-end devices.
- **Archive determinism.** The bundled snapshot contains revised historical data and is a fixed reference, not a live mirror. Evaluation measures alert consistency, not predictive accuracy.

## Repository layout

```text
app/                 Next.js routes, layout, global and workspace styles
components/          Workspace, Chart, Investigation, Desk, Portfolio, Navigation, Modal, format
src/                 domain logic: model, time, analysis, forensics, replay, read, relevance, catalog
jobs/                ingestion, SQLite store, sync, FX reconciliation, evaluation, benchmark, screenshots
tests/               Node unit/integration tests and the Playwright browser check
data/history.json    bundled snapshot (sources, 6,807 rows, 367 releases)
docs/                evaluation, benchmarks, screenshots and the pre-implementation design record
.local/              ignored runtime state: SQLite database, verification screenshots
```

## Design record

The [implementation plan](docs/implementation-plan.md), [research notes](docs/research.md) and [technical design](docs/technical-design.md) are kept as pre-implementation records. This README describes the delivered system. The retired prediction-market application remains available at Git revision `cc7ff60`.

## Data licences and disclaimer

Source providers retain their own terms: review the [ECB reuse conditions](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) and [disclaimer](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html), the [Coin Metrics licence](https://coinmetrics.io/community-network-data/) (CC BY-NC 4.0) and the Treasury, MFapi and Federal Reserve terms before publishing or redistributing data. PolyIntel is research software. It does not provide investment advice, and its hypothetical scenarios are not forecasts or account performance.
