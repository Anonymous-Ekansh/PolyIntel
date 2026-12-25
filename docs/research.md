# PolyIntel research and feasibility

Repository baseline `cc7ff60` on main · reviewed 25 December 2026 · planning only

## What is worth keeping

Static review covered the tracked tree, recent history, manifests, routes, stores, chart paths, services and configuration. No dependency installation, application execution or load test was part of this review. The README describes several generations of the product together. Trace the imports from the six pages before deciding what to migrate.

| Finding in the current tree | Consequence for the redesign |
| --- | --- |
| [Layout](../app/layout.tsx), [providers](../app/providers.tsx) and [navigation](../components/NavBar.tsx) already give the App Router a shared shell, TanStack Query and tooltip support. [UI primitives](../components/ui) and strict TypeScript are usable. | Retain these seams. Replace the navigation, metadata, neon tokens, scanlines and screen-wide monospace in [globals](../app/globals.css) and [Tailwind](../tailwind.config.ts). Verify keyboard behavior of reused controls. |
| Home, Analyze and Intelligence call [lib/api.ts](../lib/api.ts), which defaults to a browser request to localhost port 5001 and a generic `any` response. Markets and Watchlist call [Next's markets route](../app/api/markets/route.ts). [Market detail](../app/market/%5Bid%5D/page.tsx) mounts [MarketResearchPage](../components/market/MarketResearchPage.tsx) backed by [Express](../backend/routes/markets.js). | One same-origin, validated read contract. Retire both sets of provider proxies. The parallel deep-dive components, panels, scanner and WebSocket hook are poor starting points for the new surface. |
| The detail page's [VolumeChart](../components/market/VolumeChart.tsx) generates 13 prior days from one daily value and randomness, then plots a moving average. Separate [advisor](../app/api/advisor/route.ts) and [dashboard](../app/api/dashboard/route.ts) handlers also synthesize inputs. [formatPercent](../lib/utils.ts) guesses scale by magnitude. | Never migrate these observations or scores. Use explicit units, precision and missing values. A yield of 0.75% must render as 0.75%. |
| [Server startup](../backend/server.js) launches timers per process. [Anomalies](../backend/services/anomaly.js) live in memory and approximate a 14-day baseline from lifetime volume. [Correlations](../backend/services/correlation.js) use price levels, server-local days and one last A tick against every B tick on that day. | Persist input versions outside the web process. Require actual prior observations and unique matched change intervals. Missing or constant samples produce an explanation. |
| [News aggregation](../backend/services/newsAggregator.js) can substitute the current time for missing publication dates. The detail handler collapses failed subrequests to empty collections. [Watchlists](../hooks/useWatchlist.ts) store contract IDs locally, while [Zustand](../store/useAppStore.ts) has separate settings and simulation keys. | Preserve uncertainty and distinguish unavailable from empty. Leave old keys untouched, never infer financial instrument identities from them. |
| [Root](../package.json) and [backend](../backend/package.json) have separate lockfiles and no test scripts. Next is pinned to 14.2.35. No tracked migrations, test suite or CI workflow were found. | Establish a reproducible baseline and separately test a supported runtime/framework upgrade before public release. Add data regression tests before visual replacement. |

These paths refer to the baseline. After cleanup inspect them with `git show cc7ff60:<path>`.

## Product research that changed the design

Public documentation establishes the following capabilities. The proposed choices are design judgments, without assuming access to paid workspaces.

| Product pattern | Decision for PolyIntel |
| --- | --- |
| [Koyfin historical graphs](https://www.koyfin.com/help/charts-and-graphs/) support series comparisons, tables and saved chart configurations. | Keep one shared time selection and a table equivalent. Default to a meaningful comparison, such as nominal versus real yields, and preserve it in the case link. |
| [TradingView Bar Replay](https://www.tradingview.com/support/solutions/43000474024-how-do-i-turn-bar-replay-on/) synchronizes charts and documents where real-time quotes remain visible. | Apply the cut to every panel, annotation, tooltip and export. Make a deliberate return to the latest snapshot necessary. |
| [AlphaSense](https://www.alpha-sense.com/solutions/market-intelligence-platform/) connects answers to supporting passages. | Cite the release paragraph and the exact observation rows behind a calculation. Give contradictory evidence equal access. Defer generative summaries. |
| [Macrobond](https://www.macrobond.com/platform/analysis) emphasizes metadata and revision history. [ALFRED](https://fred.stlouisfed.org/docs/api/fred/realtime_period.html) distinguishes historical knowledge from today's view. | Let a reviewer freeze the data version and inspect revisions. Date-level vintages alone cannot establish intraday availability. |

The opportunity is a small, reviewable investigation that catches a plausible timing error. A second analyst should be able to reproduce the observation, challenge an interpretation and identify what would change the conclusion.

## Data checks

Read-only HTTPS requests returned the following results without credentials on the review date. These are observations of coverage and schema, without an uptime guarantee or a license determination. No feed dumps or provider credentials were saved.

| Tested request | Result and caveat |
| --- | --- |
| Treasury annual XML for [nominal](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2022) and [real](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value=2022) curves | Each returned 249 ten-year entries in 2022. The [feed specification](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) supports monthly and yearly requests. Treat `NEW_DATE` as a session date. The returned Atom update field on historical entries can be years later. |
| ECB EXR [annual CSV](https://data-api.ecb.europa.eu/service/data/EXR/D.USD+JPY+GBP.EUR.SP00.A?startPeriod=2022-01-01&endPeriod=2022-12-31&format=csvdata) | 257 rows each for USD, JPY and GBP per EUR in 2022. The [three-day sample](https://data-api.ecb.europa.eu/service/data/EXR/D.USD+JPY+GBP.EUR.SP00.A?startPeriod=2022-11-09&endPeriod=2022-11-11&format=csvdata) included normal status A, decimal values, identifiers, dates and quoted text containing commas. Use a real CSV parser. |
| Archived primary releases from [BLS](https://www.bls.gov/bls/news-release/cpi.htm), [Federal Reserve](https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a.htm), [ECB](https://www.ecb.europa.eu/press/pr/date/2023/html/ecb.mp230914~aab39f8c21.en.html) and [Bank of Japan](https://www.boj.or.jp/en/mopo/mpmdeci/state_2024/k240319a.htm) | Accessible dated documents, with varying timestamp precision. BLS explicitly warns that archived values can differ from revisions. Store the reference period, decision, effective date and release time separately. |

[Treasury's methodology](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/treasury-yield-curve-methodology) describes indicative inputs around 15:30 Eastern, normal availability by 18:00 Eastern and the December 2021 methodology change. [Both curves](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics) describe par yields. Start in January 2022 to stay on one side of that change. The [ECB schedule](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) describes concertation around 14:10 and publication around 16:00 on working days excluding TARGET closures. [Earlier ECB guidance](https://www.ecb.europa.eu/press/pr/date/2015/html/pr151207.en.html) and series labels refer to 14:15. Keep approximate times and date-effective rules. Neither feed gives an executable quote or proof of the exact first public timestamp.

## Reference investigation · 10 November 2022

**Question.** Did the daily euro observation and the US ten-year yield both measure a move after the October CPI release?

The [original BLS release](https://www.bls.gov/news.release/archives/cpi_11102022.htm) gives an embargo boundary of 08:30 New York time on 10 November, or 13:30 UTC. This is a documented release boundary. The October reference period is a different field. There is no consensus estimate in the inputs.

| Quantity | 9 Nov | 10 Nov | Change | Inspect |
| --- | ---: | ---: | ---: | --- |
| US 2Y nominal par | 4.61% | 4.34% | −27 bp | [BC_2YEAR](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202211) |
| US 10Y nominal par | 4.12% | 3.82% | −30 bp | [BC_10YEAR](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202211) |
| US 10Y real par | 1.70% | 1.43% | −27 bp | [TC_10YEAR](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value_month=202211) |
| Nominal less real, 10Y | 242 bp | 239 bp | −3 bp | PolyIntel arithmetic on both 10Y rows |
| 10Y less 2Y nominal | −49 bp | −52 bp | −3 bp | PolyIntel arithmetic on both nominal rows |
| EUR/USD, USD per EUR | 1.0039 | 0.9954 | −0.85% | [ECB statistics](https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2022-11-09&endPeriod=2022-11-11&format=csvdata), percentage change calculated by PolyIntel |

**Interpretation.** None of the preceding 214 successive 2022 ten-year nominal changes in the annual feed had an absolute size of 30 bp or more. The arithmetic split is −27 bp real and −3 bp in the nominal–real spread. This spread is a proxy. The [Fed's explanation of inflation compensation](https://www.federalreserve.gov/data/tips-yield-curve-and-inflation-compensation.htm) describes risk premia and a different fitted-curve construction. The split cannot identify a causal mechanism or isolate expected inflation.

**Timing challenge.** Under the normal schedule, the ECB sample around 13:10–13:15 UTC preceded the release, even though publication around 15:00 UTC followed it. The US interval ending around 20:30 UTC straddled the release. The next EUR/USD reference was 1.0308 on 11 November, a calculated +3.56% from 0.9954. That interval also contains other developments. The next nominal Treasury row was 14 November. A daily comparison cannot isolate the CPI effect. Treat this example as a historical reconstruction using the retrieved versions. Never present it as a recording of a 2022 PolyIntel session.

## Access decisions

- Keep upstream statistics intact and visibly attribute each source. The [ESCB reuse policy](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) and [ECB disclaimer](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html) inform separate labeling of calculations, revisions and original statistics. [BLS](https://www.bls.gov/opub/copyright-information.htm) requests credit and identifies exceptions. Record allowed storage, public display, export, attribution and review date per feed before publishing. Link to original releases with short authored descriptions. Exclude copied articles, logos and third-party charts.
- Direct sources avoid a second transformation. [FRED's terms](https://fred.stlouisfed.org/legal/terms/) warrant a series-level rights review before adding vintage imports. Keep ALFRED as a future option where a documented vintage adds value.
- [Alpaca's data plans](https://docs.alpaca.markets/us/v1.1/docs/about-market-data-api) distinguish IEX real-time coverage from consolidated coverage and specify recent-history limits. A personal account does not establish public redistribution rights. A future equity pilot needs documented entitlements, corporate actions, stable identifiers, delisting handling and exchange calendars. Futures also need actual contract months, roll rules and exchange permissions. Defer both.
- A small reviewed event catalog is feasible. A comprehensive real-time world news archive with first-publication history and republication rights remains outside the budget of this design. A missing event match is a report on catalog coverage only.
