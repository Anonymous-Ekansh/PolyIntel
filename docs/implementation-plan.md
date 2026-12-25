# PolyIntel · Market forensics

**Final implementation plan · 25 December 2026 · No implementation started**

[Research, repository audit and sample data](research.md) · [Engineering design, formulas and data contracts](technical-design.md)

## Product decision

Build a daily investigation desk for rates and currencies. Start with a move or a public event. Reconstruct the observation window, measure what changed relative to history, test the explanation against related instruments and leave a brief another person can verify.

The central interaction is **checking whether an event could even fall inside the move being discussed**. One date on a chart can hide several market clocks. PolyIntel puts sample times, publication times and evidence on the same timeline. An analyst can challenge a tempting explanation before sharing it.

A finance enthusiast should learn what a 30 basis point move means. An analyst should be able to reproduce the calculation and test a competing explanation. An investor reviewing an old thesis should see which information arrived later. They use the same case, with definitions and detailed calculations available on demand.

### The first five minutes

Open **10 November 2022 · US inflation release**. The [verified reference case](research.md#reference-investigation--10-november-2022) supplies the inputs.

1. Select the US ten-year yield move. It fell from 4.12% to 3.82%. Check how many valid changes in the preceding 120 intervals were at least 30 bp in either direction.
2. Expand the curve. The two-year fell 27 bp, so the ten-year less two-year slope fell 3 bp. Switch to the real-yield comparison. The ten-year real yield fell 27 bp and the nominal–real spread fell 3 bp. These two different spreads happen to have the same change.
3. Select the CPI release. The ECB euro reference observation for that date likely preceded the release, even though publication came later. Strike the same-day euro move from the list of supporting evidence. Keep it visible under **Challenges**.
4. Advance one day. The next EUR/USD reference rose 3.56%. The US curve has no new observation that day. Inspect both endpoints, the longer window and possible competing developments. Avoid assigning the entire move to CPI.
5. Save a brief with the sourced facts, the timing objection and an open question about the first minutes after release. Answering that question would require suitably licensed intraday observations.

A convincing outcome is a reader revising a claim because of the evidence. The software must also support a quiet day, a large move without a documented catalyst and a major event without an unusual move.

### What a saved finding looks like

> **Did the euro corroborate the US rates move?**
>
> **Observed** · The US ten-year par yield fell 30 bp between 9 and 10 November. The [Treasury observations](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202211) span the [CPI release](https://www.bls.gov/news.release/archives/cpi_11102022.htm) under the ordinary sampling schedule.
>
> **Challenge** · The [ECB observation](https://data-api.ecb.europa.eu/service/data/EXR/D.USD+JPY+GBP.EUR.SP00.A?startPeriod=2022-11-09&endPeriod=2022-11-11&format=csvdata) that would appear beside that move on a daily chart likely predates the release.
>
> **Assessment** · Same-date FX data cannot corroborate a post-release move. The next observation spans nearly a full day of other news. The immediate response remains unknown.

## Release boundary

| Include in v1 | Keep outside v1 |
| --- | --- |
| Nine daily source series from January 2022. US nominal 2Y, 5Y, 10Y and 30Y, real 5Y and 10Y, plus EUR/USD, EUR/GBP and EUR/JPY. Derived curve slope and matched nominal–real spreads. | Tick feeds, stock screens, continuous futures, portfolio returns, order books and options analytics. |
| Prior-window rarity, a reviewed global event catalog, date-aligned comparisons, synchronized replay, inspectable calculations and a local evidence notebook. | Automated causality, probability of a trade winning, sentiment scores, social feeds, investment advice, generative answers and collaborative accounts. |
| One curated sample collection plus open investigation of any covered series/date. Daily refresh with per-source status. | A claim to know every catalyst, a market-wide live news service or an exact historical tape. |

Keep **PolyIntel** as the name. End the Polymarket-specific product at cutover. Prediction contracts would need their own resolution rules, probability units, liquidity checks, timestamps and rights. Reconsider them only if a concrete future investigation needs that evidence.

### Global context with defensible coverage

Start with at least 24 distinct, manually reviewed primary-source events, spanning at least four jurisdictions, including one complete calendar year of US CPI releases. Cover institutions and fiscal events beyond the US. Show the catalog end date, gaps and category scope. Add entries after material decisions and review weekly. A single maintainer can check a small catalog against original releases. If maintenance stops, show the last reviewed date and keep historical cases available.

Ship four guided cases using the same engine as an arbitrary investigation.

| Case and primary record | Analytical question | Failure it should expose |
| --- | --- | --- |
| [US CPI, 10 Nov 2022](https://www.bls.gov/news.release/archives/cpi_11102022.htm) | Which observations straddle the release? | Confusing FX publication with sampling. |
| [UK Growth Plan, 23 Sep 2022](https://www.gov.uk/government/publications/the-growth-plan-2022-documents/the-growth-plan-2022-html) | What does EUR/GBP show about sterling against the euro? | Reversing the pair or inferring gilt returns from an FX move. Keep timing uncertain without stronger release evidence. |
| [US bank funding program, 12 Mar 2023](https://www.federalreserve.gov/newsevents/pressreleases/monetary20230312a.htm) | Which sessions surround a Sunday announcement? | Inventing a weekend close or ignoring concurrent developments. |
| [Bank of Japan framework change, 19 Mar 2024](https://www.boj.or.jp/en/mopo/mpmdeci/state_2024/k240319a.htm) | Did the euro–yen cross behave unusually against its own history? | Treating an expected policy change as a measured surprise or a cross rate as a pure yen factor. |

Add [ECB decisions](https://www.ecb.europa.eu/press/pr/date/2023/html/ecb.mp230914~aab39f8c21.en.html) and [FOMC releases](https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a.htm) to the searchable catalog. Separate announcement and effective dates. Reserve “surprise” for a future dataset with documented pre-release consensus and comparable units.

## How people work

Use three navigation entries, **Moves**, **Events** and **Notebook**. Both discovery routes open the same investigation. Source status and methodology remain available from every view.

| Entry | Interaction | Result |
| --- | --- | --- |
| `/` · Moves | Default to the last five completed source sessions. Filter by family, direction and date. Show signed size, prior count/denominator, coverage and matching release count. Expand a date group. | Open a focal change in one action. If there are no flags, offer all moves and a clearly dated historical example. |
| `/events` · Events | Search by country, agency, category or date. Review the release and its original link before selecting a comparison. | Open aligned before/after intervals by instrument. A release with no eligible observation remains discoverable. |
| `/investigate` · Case | Pin the focal series and date or event. Select up to three peers, inspect a comparison, step the replay cursor, view sources and record a challenge. | URL encodes mode, snapshot, method, cursor, focus and peers. Back/forward restores selection. Plain links reproduce the public evidence. |
| `/notebook` · Notebook | Save a named case locally, reopen, compare with newer data, fork, print or export a versioned file. | Notes stay on this device unless explicitly exported. Explain browser storage loss and provide import. Private notes never appear in shared links. |

**Case structure.** Start with a question. Keep a short list of observations, candidate interpretations, challenges and unresolved questions. Each fact cites a source document or calculated measure. Each interpretation links to evidence and exposes the action “What would weaken this?” A reviewer can mark evidence as supporting, challenging or context only. Show missing citations before export and label unsupported text as an analyst note. Never auto-generate a verdict.

**Event discovery.** First list records inside the selected observation interval, then uncertain timing and adjacent context within one prior and one following session when visible. Within groups, show explicit topic matches first and then chronological order. Explain the connection in ordinary language. Preserve other nearby events so an editor's tags cannot silently select a preferred story. Include a clear “No matching release in the reviewed catalog” state.

## Visual and interaction system

The desk should read like a carefully typeset research note with interactive exhibits. Begin on the move list. Give screen space to comparisons, sources and uncertainty. Avoid a wall of KPI cards, floating glass panels, glowing ticker strips and decorative maps.

```text
PolyIntel     Moves    Events    Notebook       Reconstruction · 10 Nov 2022
US 10Y par yield     4.12% → 3.82%    −30 bp                Inspect inputs
────────────────────────────────────────────────────────────────────────────
Observation windows · UTC                            │ Evidence
EUR/USD       ──────●       ····· published          │ [1] BLS release
CPI                         │ 13:30                  │ [2] Treasury rows
US 10Y        ──────────────┼────────────────●       │ [3] ECB reference
              Previous   10 Nov   Next               │
─────────────────────────────────────────────────────│ Challenges
Curve    Nominal vs real    Compare    Source rows   │ FX sampled earlier
10Y nominal  −30 bp    Real  −27 bp    Spread  −3 bp │ Add note · Save case
```

The sketch shows hierarchy only. The implemented timeline must scale to actual times, draw uncertainty bands, distinguish sampled and published markers, and link every selection to a source row. Daily level charts show discrete observations with gaps. Never imply an intraday price path between the endpoints.

- **Layout.** On wide screens use a 12-column grid up to 1520 px, eight columns for exhibits and four for evidence. Keep the cursor and mode visible while scrolling. Use a 4 px spacing scale, 16–24 px gutters, rules and 4–6 px radii. At tablet width the evidence list follows the chart. Below 768 px stack the summary, interval diagram, evidence and comparison with sticky step controls. No page-wide horizontal scroll.
- **Type and color.** Use a readable system sans at 15/22 px, 24/30 px case headings and tabular numbers. Reserve JetBrains Mono for numeric columns, timestamps and identifiers. Use ink `#172735` on paper `#F7F8F6`, white exhibits, slate `#4B6070` labels and blue `#1859A2` for focus. Teal `#08695B` and rust `#963E26` denote positive and negative changes with signs. Amber `#815300` marks uncertainty. A rising yield has no implied portfolio benefit.
- **Charts.** Use small multiples with a shared cursor and direct labels. Keep bp and percent axes separate. A comparison table shows quote direction, time, sample size and dropped intervals. Link hover, focus and tap in both directions between row, mark and citation. Never encode evidence strength by color alone.
- **Access.** Provide keyboard stepping, visible focus, a skip link, textual chart summaries, equivalent tables, reduced motion and 44 px touch targets. Test WCAG 2.2 AA contrast, zoom and screen-reader announcements. Print on white with numbered sources, time zone, cutoff and method.
- **Failure states.** Show a source-specific explanation and last successful date for a delayed feed. Distinguish a scheduled closure, pending release, short baseline, missing value and a lack of evidence. Keep unaffected observations available. A broken source link retains the locator and last verification date.

## Technical direction and migration

Use a single Next.js application plus a scheduled Node importer sharing a TypeScript domain library and PostgreSQL. The job retrieves and versions source observations. The web application reads a consistent snapshot, performs deterministic calculations and produces a single case projection shared by the UI and export. The [technical design](technical-design.md) defines the storage, replay rules, rarity calculation, comparison windows, APIs and operations.

Two decisions make this maintainable. Daily public reference data supports a useful demonstration without a paid feed dependency. A small universe allows on-demand calculations over versioned rows and avoids operating a second public API. Hosting, storage and manual source review still have costs. Start with a local database and one scheduled job. Measure before choosing a hosted tier.

Build beside the existing routes under a development-only preview path. Keep the legacy entry points working until the new workflow passes its release checks. Reuse the app shell, providers, basic controls and chart library. Replace domain types, data access, chart semantics, formatting and local state. Make removal a separate reversible commit.

At cutover send `/markets`, `/analyze` and `/intelligence` to Moves with a brief transition notice. Explain retired contract links on `/market/[id]` and old lists on `/watchlist`. Preserve old local keys without reading credentials or converting position IDs. Remove the Express service, timers, legacy APIs, scoring, portfolio simulation, dormant UI trees and unused dependencies after checking imports. Retire old API paths explicitly. Rewrite the README and environment guide for the new deployment, retaining the baseline commit for rollback.

## Delivery plan

Estimates assume one developer working full time, familiar with TypeScript and SQL. Budget **8–11 weeks** including review. Each phase ends with a usable demonstration and a local commit. Commit independently reviewable intermediate milestones as well. Nothing is pushed by the agent.

| Phase | Work and dependencies | Exit test |
| --- | --- | --- |
| 0 · Baseline and rights, ½–1 week | Record existing build/lint results, establish supported Node/Next versions, isolate upgrades, add CI and review each source's storage, display and export terms. Verify calendars, field mappings and the four case sources. | Clean setup is documented. A rights matrix and independently checked example exist. Unapproved inputs have a local-only or citation-only path. |
| 1 · First investigation, 1½–2 weeks | Deliver a narrow path from Treasury XML and one BLS release through migrations, typed units, versioning and the preview investigation. Include enough history for the baseline. | Reproduce the November case's −30 bp change, both −3 bp spread changes and −27 bp real component. Open original rows. Reimport twice without duplicates. |
| 2 · Daily desk, 1½–2 weeks | Add ECB, source calendars, all nine series, scheduled refresh, flags, coverage, event search and the interval diagram. Build the catalog alongside the UI. | The same-day FX timing objection and next-day US gap are visible. A provider outage leaves honest partial output. Any covered day can open without editorial content. |
| 3 · Relationships and replay, 1½–2 weeks | Add paired changes, interval exclusions, the two replay modes, correction handling and shareable URLs. Capture real snapshots from the first available job. | A holiday mismatch cannot fabricate a pair. Rewind removes future evidence everywhere. A correction changes a new snapshot while an old link still reproduces the prior values. |
| 4 · Notebook and cases, 1–1½ weeks | Complete local save/import, fork and diff, printable brief, keyboard/mobile flows, catalog and guided cases. | A second reviewer can reconstruct the case from a clean browser and its export. A public link contains no private note. All four cases and an unguided investigation pass. |
| 5 · Reliability and cutover, 2–2½ weeks | Exercise failures, run performance and accessibility checks, rehearse restore, validate with users, switch navigation and remove the legacy stack. Document setup, data rights, methodology, decisions, measured performance and incident recovery. | Pass release checks below. Rollback restores the last working build without destructive database changes. |

**Scope control.** If schedule slips, cut visual flourishes, additional guided narratives beyond four and optional comparison presets first. Preserve source accuracy, timing, a working case export and the full path from a move to a challenge. A useful internal preview exists at phase 2.

### Release checks

- **Evidence integrity.** Every displayed metric resolves to versioned inputs and a formula. Independently recompute all four guided cases from source rows. Verify negative yields, reversed quote direction, near-zero levels, missing days, tied ranks, daylight-saving weeks, overlapping events and a withdrawn observation.
- **Detection review.** Use 2022–23 for development, reserve 2024–25 for a chronological holdout and document that the November 2022 example was selected retrospectively. Publish flag counts, exclusions and threshold sensitivity by series. Inspect missed and unhelpful moves. Avoid any trading-performance claim.
- **Product utility.** Ask five trial readers to identify an unusual move, find its original rows and explain a timing objection. Target four of five completing the task unaided within five minutes. Log where they misread a unit, time or claim, then repeat failed tasks after fixes.
- **Reliability.** On the full covered history report hardware, dataset size, cache state and p50/p95 for 20 concurrent readers. Target warm p95 under 400 ms for Moves and 800 ms for a case, excluding external links. Verify a fresh setup, offline demo, failed import, restart and restore. Measure these targets before claiming performance.
- **Portfolio walkthrough.** Publish in-repository setup instructions, an architecture diagram, a case brief, a short decision log and actual benchmark results. Demonstrate a rejected explanation, an input revision and a reproduced older brief. These show market conventions, data engineering and production judgment in one reviewable project.

Begin phase 0 when implementation starts. Keep deployment and any paid data agreements separate from the local build.
