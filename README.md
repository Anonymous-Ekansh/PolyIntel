# PolyIntel

Investigate unusual moves in US rates, the euro, Indian equity index funds and crypto. Start with a move, place nearby releases on the same timeline, compare aligned windows, step a replay cursor and check the original rows. The app runs locally, including without network access after dependency installation.

## Start

Use Node.js 22.14 or newer with built-in SQLite and npm. The first build was verified with Node 26.13.0. No API keys or database daemon are required.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [PolyIntel](http://127.0.0.1:3000). For a production build, run `npm run build` followed by `npm start -- --hostname 127.0.0.1`.

**Forensics** is the primary workspace. Select any covered instrument, step the cursor, and inspect:

1. **The move.** The latest completed change up to the cursor, ranked against the preceding 120 expected intervals. A change is flagged when at most 2% of those moves were as large and it clears 5 bp for yields, 0.50% for FX, 1% for Indian fund NAVs or 3% for crypto.
2. **The event timeline.** Releases inside the sampling interval are candidates for review. Releases one calendar day either side, date-only records and uncertain timings stay visible and labelled.
3. **The comparison.** A paired-change scatterplot, Pearson correlation and residual against a chosen peer over two non-overlapping windows of 60 common dates. Shared calendars, asynchronous samples and a common factor can drive co-movement.
4. **Historical analogues and unusual moves.** Earlier same-sign moves of similar size and flagged moves across all instruments in the last 120 days. Use the market filter for India, crypto, US rates and FX.
5. **Cross-asset moves and observations.** The latest completed session for every instrument at the cursor, and the underlying rows with source links.

Every selection lives in the URL (`/investigate?day=…&time=…&symbol=…&peer=…&event=…&mode=captured`), so a link reproduces the same evidence. Back and forward restore it.

### Replay modes

- **Historical reconstruction** (default) cuts observations and releases at the cursor using the current archive. It can include later revisions.
- **Captured history** (`mode=captured`) uses only a publication PolyIntel saved at or before the cursor. It is available only for the period since the first local sync. The app reports when no capture exists.

The cursor hides all later rows and releases from the page, comparisons, analogues and source list. Replay is not a trading backtest.

### Other views

- **Briefing** opens the 10 November 2022 CPI release and models its daily moves on the example or your saved USD portfolio. Replace the positions with your own market values and bond modified durations. Saved exposures stay in browser local storage on that origin.
- **Events** searches the reviewed catalog by source, title, date, category or linked exposure. Each row has a link into Forensics.
- **Markets** lets you inspect any covered day and change instrument or history window. Arrow keys on the chart read individual observations. **View data** gives source-linked daily rows.
- **Portfolio** stores the USD exposures used by the hypothetical scenario: modified duration for bonds, FX changes for foreign cash. **Export brief** creates a printable report or a local JSON file.

### Guided cases

- [US CPI, 10 November 2022](/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR): the 10Y yield fell 30 bp; the same-date ECB reference likely preceded the release.
- [India RBI summary, 6 June 2025](/investigate?day=2025-06-06&time=23:59&symbol=BANK&peer=NIFTY50&event=india-repo): the published summary followed the 15:00–16:00 IST sampling window.
- [Bitcoin halving, 20 April 2024](/investigate?day=2024-04-20&time=23:59&symbol=BTC&peer=ETH&event=btc-halving): the block timestamp sits inside the daily UTC change.

## Data and coverage

The [bundled snapshot](data/history.json) was checked on 25 December 2026 and covers 1 January 2022 through 24 December 2026. It contains 6,807 daily rows and 18,602 reference values across 14 series. No simulated prices fill gaps.

| Source | Data | Update path |
| --- | --- | --- |
| [US Treasury XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Nominal 2Y, 5Y, 10Y and 30Y par yields and real 5Y and 10Y par yields in percent | Annual data files, published together after matching the two sets of session dates |
| [ECB statistics](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) | USD, GBP and JPY per euro, ECB EXR daily reference rates | Annual CSV files with currency, direction and observation-status checks |
| [MFapi](https://www.mfapi.in/) | Direct-growth NAVs for UTI Nifty 50 Index Fund, UTI Nifty Next 50 Index Fund and Motilal Oswal Nifty Bank Index Fund | One scheme JSON per fund, checked against scheme code, ISIN and Indian trading days |
| [Coin Metrics Community](https://community-api.coinmetrics.io/) | Bitcoin and Ethereum daily `PriceUSD` reference (CC BY-NC 4.0) | One paginated request; rows are held until 00:00 UTC on the following day |
| [Federal Reserve monetary policy news](https://www.federalreserve.gov/feeds/press_monetary.xml) | Official RSS publication times, titles and links | Accumulated across polls and deduplicated by release URL |
| [Reviewed catalog](src/catalog.ts) | Selected BLS CPI releases, US, UK, EU, Japanese, Indian and crypto announcements | Manually checked primary sources with release clocks where verified |

The loaded catalog has 367 releases, including 18 reviewed editorial entries not already present in the Fed archives. The BLS feed denied automated access during setup, so the app uses individually verified archives. Policy, geopolitical and economic coverage is selective. Earnings, stock prices, general news wires, trade execution, exact intraday reactions and exchange feeds are outside this version.

Sources supply the reference data. PolyIntel calculates changes, statistics, ranks and scenarios. Review the [ECB reuse conditions](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html), the [ECB disclaimer](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html), the [Coin Metrics licence](https://coinmetrics.io/community-network-data/) and the other providers' terms before publishing or redistributing. The app has no external deployment configuration.

### Clocks and calendars

- US yields sample around 15:20–15:40 New York on Treasury sessions.
- ECB references sample around 14:00–14:25 Frankfurt on TARGET working days.
- Indian fund NAVs sample close-of-day 15:00–16:00 IST and are held until 06:00 IST the next calendar day.
- Crypto rows for day D are fixed at 00:00 UTC on D+1. Trading continues through weekends.
- India and crypto events use their own publication zones in the timeline; all sample times are estimates, separately from publication.

## Update and recovery

Run these commands from the repository root. The web server never starts an importer. Refresh the page after a publication.

| Command | Effect |
| --- | --- |
| `npm run sync` | Initialize the local database from the archive if needed. Refresh the current UTC year, missing or failed years, Fed news, Indian fund NAVs and crypto prices. |
| `npm run watch:feeds` | Run the same update immediately and then every six hours while the process is active. Start only one watcher. |
| `npm run sync -- --full` | Reconcile every year back to 2022. Use periodically to detect historical corrections and after year-end. |
| `npm run sync -- --full --seed` | Also replace the tracked archive after a successful refresh. Review the diff and verify before committing. |
| `npm run check:fx` | Compare each archived FX observation against the independent [ECB XML download](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml). An optional local XML path can follow `--`. |

[Source adapters](jobs/sources.ts) and [asset adapters](jobs/assets.ts) use fixed HTTPS endpoints, cap responses, validate required columns, reject conflicting duplicates, and retry transient failures at most twice with backoff. Long Retry-After responses defer work to a later run. Source failures are reported in **Data sources**. A one-shot sync returns nonzero on partial failure. An unchanged response reuses its content version. A failed source retains its last good batch while independent sources can advance.

[SQLite storage](jobs/store.ts) uses WAL, immutable batches, publication manifests, check history and an observations view. Annual rows contain a session date followed by exact value strings in [field order](src/model.ts). The application opens the latest committed publication read-only and falls back to the bundled archive if the database cannot be read. Back up `.local/polyintel.sqlite` with SQLite's backup command before maintenance. The database is local and ignored by Git. Old publications are retained for inspection. The UI presents the latest revision of history and cannot reconstruct everything a trader knew at an earlier time.

Health reflects the latest check, import errors and expected sessions after each market's deadline. A check older than 36 hours is stale. RSS can be quiet for weeks. Its last publication date is shown independently of importer health. Update [weekday exceptions](src/analysis.ts) beyond 2026 and review early closes against official releases and the [SIFMA calendar](https://www.sifma.org/resources/general/holiday-schedule). Unknown weekday gaps suppress calculations.

## Interpreting a briefing

- Session alignment uses [Treasury's approximate observation schedule](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/treasury-yield-curve-methodology), the ECB reference procedure and the declared India and crypto clocks above. Approximate guard windows are 15:20–15:40 New York and 14:00–14:25 Frankfurt. Bracketing a release establishes timing compatibility only.
- Rarity compares absolute changes, including ties, across the preceding 120 expected intervals with a minimum of 100 observations. Yield levels use percent and changes use basis points. FX, Indian NAV and crypto changes are simple percentage returns in the displayed direction.
- [Research channels](src/relevance.ts) map events to selected factors and sectors by transparent editorial rules. Linked amounts count matching holdings at entered USD values. The hypothetical result instead covers all modeled positions with valid data. Sector questions do not price equity or industry risk.
- The [scenario engine](src/analysis.ts) applies minus modified duration times yield change in decimal units times USD value. For foreign cash it applies the change in USD per unit, deriving sterling and yen through same-date euro crosses. USD cash is unchanged. Missing required legs suppress the total. Half and reverse scenarios scale **contributions**. The estimates omit convexity, carry, spreads, hedges and transaction costs.
- The resulting total combines asynchronous daily moves. It cannot establish causality, historical portfolio performance or expected returns.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run evaluate
```

`npm run evaluate` reads the checked-in snapshot, compares every holdout score with a slower prefix-only recomputation and rewrites [docs/evaluation.md](docs/evaluation.md) with flag counts for all 14 series.

For browser checks, start the server, then run `npm run test:browser` in a second terminal with Google Chrome installed. Set `TEST_URL` to use another local port. The test uses an isolated profile, verifies navigation, responsiveness, saving and exporting, the investigation workspace, and writes screenshots to `.local/`.

## Design record

The [original plan](docs/implementation-plan.md), [research](docs/research.md) and [target architecture](docs/technical-design.md) record the design before implementation. The current app uses SQLite, local browser storage, native SVG and server-rendered snapshots. Multi-user PostgreSQL, entity graphs, local notebooks and captured-history seeding from the first sync remain future work. The retired prediction-market application is available at Git revision `cc7ff60`.
