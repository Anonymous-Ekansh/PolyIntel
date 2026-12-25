# PolyIntel

Investigate a release, check which market observations bracket it and replay those changes against a USD portfolio. This first release covers rates and foreign cash. It runs locally, including without network access after dependency installation.

## Start

Use Node.js 22.14 or newer with built-in SQLite and npm. The first build was verified with Node 26.13.0. No API keys or database daemon are required.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [PolyIntel](http://127.0.0.1:3000). For a production build, run `npm run build` followed by `npm start -- --hostname 127.0.0.1`.

1. **Briefing** opens the [10 November 2022 CPI release](https://www.bls.gov/news.release/archives/cpi_11102022.htm). Inspect the highlighted US ten-year yield observation. Choose EUR/USD and compare dates. The ECB's same-day reading likely preceded the release.
2. **Portfolio** starts with a clearly marked example. Replace the positions with your USD market values and bond modified durations. Saved exposures stay in browser local storage on that origin. Clearing browser data removes them.
3. **Events** filters by source, title, date, category or linked exposure. Open another release to compare historical changes. Date-only records let you inspect markets without assuming an announcement time.
4. **Markets** lets you inspect any covered day and change instrument or history window. Use arrow keys on the chart to read individual observations. **View data** gives source-linked daily rows.
5. **Export brief** creates a printable report or a local JSON file containing positions, assumptions, original links, selected scenario and data revision. Treat these files as private.

## Data and coverage

The [bundled snapshot](data/history.json) was checked on 25 December 2026 and covers January 2022 through 24 December 2026. It contains 11,289 reference observations. These are historical values from official sources. No simulated prices fill gaps.

| Source | Data | Update path |
| --- | --- | --- |
| [US Treasury XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Nominal 2Y, 5Y, 10Y and 30Y par yields and real 5Y and 10Y par yields in percent | Annual data files, published together after matching the two sets of session dates |
| [ECB statistics](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) | USD, GBP and JPY per euro, ECB EXR daily reference rates | Annual CSV files with currency, direction and observation-status checks |
| [Federal Reserve monetary policy news](https://www.federalreserve.gov/feeds/press_monetary.xml) | Official RSS publication times, titles and links | Accumulated across polls and deduplicated by release URL |
| [Reviewed catalog](src/catalog.ts) | Selected BLS CPI releases and official US, UK, EU and Japanese announcements | Manually checked primary sources with release clocks where verified |

The initial catalog has 27 releases including 15 RSS entries. The BLS feed denied automated access during setup, so the app uses individually verified archives. Policy, geopolitical and economic coverage is selective. Earnings, stock prices, general news wires, trade execution, exact intraday reactions and exchange feeds are outside this version.

Sources supply the reference data. PolyIntel calculates changes, statistics, sector prompts and scenarios. Review [ECB reuse conditions](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html), the [ECB disclaimer](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html) and the other providers' terms before publishing or redistributing. The app has no external deployment configuration.

## Update and recovery

Run these commands from the repository root. The web server never starts an importer. Refresh the page after a publication.

| Command | Effect |
| --- | --- |
| `npm run sync` | Initialize the local database from the archive if needed. Refresh the current UTC year, missing or failed years and Fed news. |
| `npm run watch:feeds` | Run the same update immediately and then every six hours while the process is active. Start only one watcher. |
| `npm run sync -- --full` | Reconcile every year back to 2022. Use periodically to detect historical corrections and after year-end. |
| `npm run sync -- --full --seed` | Also replace the tracked archive after a successful refresh. Review the diff and verify before committing. |
| `npm run check:fx` | Compare each archived FX observation against the independent [ECB XML download](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml). An optional local XML path can follow `--`. |

[Source adapters](jobs/sources.ts) accept fixed HTTPS endpoints, cap responses, validate the required columns, reject conflicting duplicates, and retry transient failures at most twice with backoff. Long Retry-After responses defer work to a later run. Source failures are reported in **Data sources**. A one-shot sync returns nonzero on partial failure. An unchanged response reuses its content version. A failed source retains its last good batch while independent sources can advance.

[SQLite storage](jobs/store.ts) uses WAL, immutable batches, publication manifests, check history and an observations view. Annual rows contain a session date followed by exact value strings in [field order](src/model.ts). The application opens the latest committed publication read-only and falls back to the bundled archive if the database cannot be read. Back up `.local/polyintel.sqlite` with SQLite's backup command before maintenance. The database is local and ignored by Git. Old publications are retained for inspection. The UI presents the latest revision of history and cannot reconstruct everything a trader knew at an earlier time.

Health reflects the latest check, import errors and expected sessions after 16:45 Frankfurt or 18:30 New York. A check older than 36 hours is stale. RSS can be quiet for weeks. Its last publication date is shown independently of importer health. Update [weekday exceptions](src/analysis.ts) beyond 2026 and review early closes against official releases and the [SIFMA calendar](https://www.sifma.org/resources/general/holiday-schedule). Unknown weekday gaps suppress calculations.

## Interpreting a briefing

- Session alignment uses [Treasury's approximate observation schedule](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/treasury-yield-curve-methodology) and the ECB reference procedure. Approximate guard windows are 15:20–15:40 New York and 14:00–14:25 Frankfurt. The chart marks the event date and highlights the second observation. Bracketing a release establishes timing compatibility only.
- Rarity compares absolute changes, including ties, across the preceding 120 expected intervals with a minimum of 100 observations. Yield levels use percent and changes use basis points. FX changes are simple percentage returns in the displayed direction.
- [Research channels](src/relevance.ts) map events to selected factors and sectors by transparent editorial rules. Linked amounts count matching holdings at entered USD values. The hypothetical result instead covers all modeled positions with valid data. Sector questions do not price equity or industry risk.
- The [scenario engine](src/analysis.ts) applies minus modified duration times yield change in decimal units times USD value. For foreign cash it applies the change in USD per unit, deriving sterling and yen through same-date euro crosses. USD cash is unchanged. Missing required legs suppress the total. Half and reverse scenarios scale **contributions**. The estimates omit convexity, carry, spreads, hedges and transaction costs. Individual dollar amounts are rounded independently.
- The resulting total combines asynchronous daily moves. It cannot establish causality, historical portfolio performance or expected returns.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

For browser checks, start the server, then run `npm run test:browser` in a second terminal with Google Chrome installed. Set `TEST_URL` to use another local port. The test uses an isolated profile, verifies navigation, responsiveness, saving and exporting, and writes screenshots to `.local/`.

## Design record

The [original plan](docs/implementation-plan.md), [research](docs/research.md) and [target architecture](docs/technical-design.md) record the design before implementation. The current app prioritizes event-to-portfolio intelligence and uses SQLite, local browser storage, native SVG and a server-rendered snapshot. Multi-user PostgreSQL, captured-history replay and notebooks remain future work. The retired prediction-market application is available at Git revision `cc7ff60`.
