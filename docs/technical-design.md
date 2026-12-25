# Engineering design · PolyIntel v1

This document specifies the proposed data and analytical contracts. All module names, routes and operational targets below describe future work. [Research and verified example](research.md) covers the upstream assumptions.

## One application, two process entry points

Use a TypeScript modular monolith with a Next.js web entry point, a scheduled Node command from the same revision and a single PostgreSQL database. The database provides transactions, uniqueness, indexed history and a shared read boundary across deploys. A small universe of daily observations does not need a streaming platform, graph database, vector search, separate Python API or cache cluster.

```text
Treasury XML    ECB CSV    reviewed event files + calendars
      └────────────┴────────────┘
                   ↓
         scheduled importer  →  run log / quarantine
                   ↓
         validate and diff
                   ↓  one publication transaction
    PostgreSQL versions + snapshot + coverage
                   ↓
    snapshot reader → pure analytics → case projection
                   ↓
     Next.js page / same-origin JSON / printable brief
                   ↓
          browser + local notebook
```

| Proposed boundary | Owns | Constraint |
| --- | --- | --- |
| `src/domain` | Branded units, session intervals, eligibility, metrics and lineage | Pure functions. Explicit inputs for date, rules and method version. No framework, database, network or clock. |
| `src/sources`, `jobs` | Provider parsers, reviewed catalog validation, calendars, fetch budgets, backfill and publication | Only the job has provider access and database write privileges. |
| `db/migrations`, `src/server` | SQL migrations, typed parameterized queries, snapshot selection, case projections and export | One read service for server components and handlers. No internal HTTP loop. |
| `app`, `components` | App Router, navigation, stateful chart and accessible table, local notes | URL owns public selection. TanStack Query caches by the entire selection. React owns transient focus and drawers. |

Use one package lock after cutover. Prefer a small SQL driver, explicit migrations, runtime schemas, a standards-compliant CSV reader and the existing XML parser after configuration review. Keep Recharts for daily lines and use simple SVG for interval marks. Prefer a semantic table over canvas for the comparison view.

## Source and update policy

| Input | Canonical fields | Refresh and limits |
| --- | --- | --- |
| US Treasury annual/monthly XML | `NEW_DATE`, `BC_2YEAR`, `BC_5YEAR`, `BC_10YEAR`, `BC_30YEAR`, `TC_5YEAR`, `TC_10YEAR`. Source levels are percent. | Backfill each year from 2022 with two requests. Refresh both current-month files after 18:15 New York time, also checking the previous month around rollover. |
| ECB EXR CSV | `D.{USD,GBP,JPY}.EUR.SP00.A`, `TIME_PERIOD`, `OBS_VALUE`, `OBS_STATUS`, quote currency per EUR. | One combined range request per backfill year. Refresh a trailing 14 calendar days after 16:30 Frankfurt time. Review unexpected status codes. |
| Reviewed event catalog | Source URL, publisher, locator, geography, category, reference period, decision/effective time, publication precision, fact, relevance rationale and possible confounders | Versioned, schema-checked entries in Git, imported by the job. Weekly check of official archives and after selected releases. Show reviewed date ranges and named gaps per category. No claims of exhaustive news coverage. |
| Session rules | Source, IANA zone, expected date, closure/early session, observation bounds and rule provenance | Versioned annually with exceptions. Check the [ECB calendar convention](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) and Treasury dates against US fixed-income schedules. Treat [SIFMA recommendations](https://www.sifma.org/news/press-releases/sifma-recommends-an-early-market-close-on-december-23-and-a-full-market-close-on-december-26-in-the-u-s-in-observance-of-christmas-day) as prompts to verify exceptions. |

The normal budget is three primary market requests per joint working day before retries and month boundaries. Reconcile the current year weekly and earlier years quarterly. Use one request at a time per host, bounded response size and time, conditional requests when supported, and at most two retries with jitter for transient failures. Respect Retry-After and defer long waits. Never retry schema or permission failures in a tight loop.

Keep raw source precision and a canonical decimal representation. Missing, suppressed, closed, stale and quarantined are distinct states. Reject non-finite values, inverted FX quotations, duplicate keys with conflicting values and unknown required columns. Negative real yields are legitimate. Flag large jumps for review while preserving validated extreme moves. An omitted prior row is a discrepancy requiring review before a withdrawal. Never silently delete it.

## Durable state and publication

Use SQL dates for source sessions, UTC instants for clocks and original zone/precision for display. Conceptual tables follow.

| Record | Identity and important fields |
| --- | --- |
| `series` and `calendar_revision` | Stable series code, source key, unit, scale, currency orientation, tenor, calendar and effective rule version. |
| `ingest_run` and `source_artifact` | Attempt ID, feed, requested range, start/finish, status, row counts, request URL without secrets, retrieval time, content digest, parser version and retained payload pointer where permitted. Reuse identical bytes across attempts. |
| `observation_version` | Series, session, publication sequence, value or withdrawal, quality, sample bounds, upstream publication time if proven, first seen time, artifact and field locator. Unique on series, session and sequence. |
| `event_version` | Stable event ID, sequence, sourced fact fields, time bounds, attribution, review record, links and withdrawal state. Keep interpretive commentary separate. |
| `snapshot` and `source_coverage` | Monotonic sequence, publication time, selected source revisions, calendars, catalog, method version, input digest and per-feed last good/expected dates, gaps and errors. |
| Local case file | Versioned JSON containing public selection, pinned snapshot and methods, claim references, analyst notes and open questions. Store locally with explicit download/import. No user table in v1. |

1. Claim a job lock, log the attempt, fetch outside the publication transaction and validate in staging. Keep parsing failures inspectable. A crash before commit leaves the prior snapshot readable.
2. Serialize publication under a database lock. Compare each normalized row to its **latest** version. Append only changes, including a correction back to an older value. Publish matching Treasury inputs together. A failed feed keeps its last good data with stale status while independent feeds can advance.
3. Commit changed versions, coverage and snapshot atomically. Repeated identical input and coverage produce no new analytical snapshot. Track successful no-op checks in the run log. Never replace the last good snapshot on a total failure.
4. Index observations by `(series_id, session_date, sequence DESC)` and events by ID/version and publication range. Resolve the last version at or before the chosen sequence **before** filtering withdrawals, time ranges or quality. Never fall back through a withdrawn row to an older value. Preserve pinned snapshots across deploys.
5. Compute on read over bounded daily histories. Batch-load all selected series including warm-up rows. Add a materialized index only if measurements justify it. Validate old methods against saved cases before a release. If unsupported, offer the frozen brief and an explicit new analysis, never silently upgrade.

### Two honest replay modes

**Historical reconstruction** pins an input snapshot and moves a daily cursor through it. Include sessions through the selected date and public releases through the end of that New York day, using the latest eligible version in the pinned snapshot. Identify date-only sources by their own zone and wait for the full uncertainty interval to pass. Label backfilled data as potentially revised. The cursor limits observation dates and release boundaries. The result makes no claim that each value was available then.

**Captured history** selects only a snapshot actually published by PolyIntel at or before the requested instant, also enforcing observation and release eligibility. Restrict the timeline to the period since first capture. Show the actual capture time and ingestion lag. Do not backdate later imports or hand-written annotations. Before the first snapshot this mode is unavailable. Describe it as what this system recorded, which can lag public availability.

Apply the same server projection to the queue, event search, peers, domains, annotations, counts, summaries, citations and export. Exclude future results from response bodies and page metadata. Clear stale query data when moving backward. Hide retrospective notes during replay unless deliberately opened outside the replay view. A case selected with hindsight can itself disclose an outcome. Use neutral series/date titles when rewinding and disclose retrospective selection. Never present replay as a trading backtest.

## Financial methods · version 1

### 1. Compare like observations

- Yields arrive in percentage points. Daily change in basis points is `100 × (y₁ − y₀)`. A basis point is 0.01 percentage point. Use signed changes, including negative levels. Do not infer bond returns.
- FX change is `100 × (q₁ / q₀ − 1)` percent for positive levels in the declared direction. EUR/JPY rises when one euro buys more yen. The shared EUR base can drive apparent co-movement.
- For each change require consecutive expected observations on that source's calendar. A scheduled holiday can lengthen the interval. An unexplained missing endpoint invalidates the change. Never forward-fill. Display both endpoints and elapsed time. Round only for display.
- Curve slope is `100 × (10Y nominal − 2Y nominal)` bp. At 5Y and 10Y, compute the nominal–real spread in bp on identical sessions and tenors. Reconcile `Δnominal = Δreal + Δspread` before rounding. Suppress the split if either leg is absent. Treat the spread as an inflation-compensation proxy affected by premia and curve construction.

### 2. Find unusual moves

Scan only the nine source series. Use the preceding 120 expected change intervals, excluding the candidate. Require at least 100 valid changes. Count `k` with absolute size greater than or equal to the candidate's absolute size among `n` valid observations. Flag if `k/n ≤ 0.02` and size is at least 5 bp for yields or 0.50% for FX. Ties count against flagging. Show “0 of 120 previous moves were as large” with dates and coverage. Suppress ranking during warm-up.

Order by ascending fraction, then date and stable series ID. Group same-date hits for navigation without claiming independent confirmations. Retain a browse-all path. These thresholds are product defaults to evaluate for alert burden. They are neither statistical significance nor forecast probabilities. Report flags per month, ties, exclusions and sensitivity at 1%, 2% and 5% on a development period. Freeze defaults before measuring a later holdout. Do not tune to a famous day.

### 3. Place an event inside the correct interval

For a change with start and end sample bounds and a release with earliest/latest possible times, say **inside** only when the full release interval falls strictly after the latest start and before the earliest end. Mark releases wholly before or after as such. Overlaps, equality, uncertain zones and unresolved early closes are **timing uncertain**. Use documented schedule estimates with an approximate badge. Publication governs availability, while observation governs which interval could contain a move.

On ordinary sessions start with a ten-minute guard on either side of the approximate schedules supplied in the research note, including both ECB time references. This produces 14:00–14:25 in Frankfurt and 15:20–15:40 in New York. These are analytical assumptions. Label any ordering based on them as estimated and let the reader inspect the rule. Recorded exceptions override it. Test daylight-saving transition weeks separately. Where the applicable historical schedule is unverified, withhold ordering.

For an event-first query, find each series' first interval clearly bracketing the release. If ambiguous, show the neighboring samples without assigning a reaction. A user can inspect the next 1 or 5 completed sessions up to the cursor, measured from the last clearly pre-event level. Show overlapping events. Do not count the entire window as an event effect. Display same-day and adjacent context separately, with topic tags and an authored rationale. No automatic causal ranking.

### 4. Test a relationship

Default to a paired change scatterplot and table for the prior 60 common end dates, excluding the selected move. Join on **both** start and end session dates and require valid individual changes. Show exclusions, units, timestamps, aligned N and the actual range. This is a date-aligned descriptive comparison. ECB and Treasury samples are asynchronous even on shared dates.

Use Pearson correlation on matched changes, minimum 40 pairs and nonzero variance in each series. Show a second non-overlapping prior 60-date window under the same rules and highlight the selected pair separately if eligible. Avoid inference from differences between windows. Mark shared FX bases and mechanically linked series. Exclude derived spreads from the automated pair list. No filling, automatic lag search or leader/follower labels.

## Read interface and failure behavior

| Proposed request | Meaning |
| --- | --- |
| `GET /api/v1/coverage` | Latest snapshot, available captures, source cutoffs, monitored catalogs, degraded feeds and supported methods. |
| `GET /api/v1/moves` | Snapshot, replay mode, cursor, group, date range, browse/flag filter and bounded pagination. |
| `GET /api/v1/events` | Same temporal envelope, region, topic and release date filters. Only eligible event versions. |
| `GET /api/v1/investigation` | Same envelope, focal series/session or event, up to three comparison series and window. Returns inputs, metrics, event matches, exclusions and a citation map. |

Resolve “latest” once to a concrete snapshot, then require its ID. In captured mode choose the actual snapshot for the cursor first. Reject inconsistent selections. Include method, mode, cutoff, source coverage, units, precision, evidence IDs and reason codes for nulls. Use 400 for invalid selectors, 404 for absent resources, 409 for incompatible versions and 503 if there is no usable snapshot. Return partial valid results with explicit warnings. Bind cache keys and ETags to the complete normalized request and version. Never include private notes in URLs, telemetry or shared caches.

Generate a printable brief and machine-readable case from the same projection. Every computed claim resolves to an operation, method, input IDs, values, units, session dates, URLs and field/paragraph locators. Large baselines can use a versioned ordered input manifest. Preserve the selection and input digest for comparisons. Newer results require an explicit fork with a diff of inputs and conclusions. Validate imported case size, schema, identifiers and source links. Render notes as text.

## Operations and verification

Deploy one web service and one scheduled command from the same build beside managed PostgreSQL. Use local PostgreSQL for development and CI. Keep a small approved snapshot for disconnected demo seeding, plus clearly marked artificial edge cases only in tests. Gate public display, raw retention and exports independently by source. Where redistribution is unresolved use citation links and a local acquisition recipe. Never commit secrets or unapproved payloads.

Restrict fetches to configured HTTPS hosts. Disable XML external entities and expansion, enforce parser and query limits, redact logs, validate identifiers, use read-only web credentials and keep admin jobs off public routes. Alert on two missed expected updates, abnormal row loss, parser failures or failed backups. Log run IDs, duration, revisions, rejected rows, freshness and query latency. Show a public stale banner after the first missed deadline. Rehearse restore from backup and comparison of pinned case digests before launch.

Test in layers with deterministic inputs. Use unit and property tests for units, signs, ties, constant series, window boundaries and decomposition. Use parser fixtures for quoted CSV, namespaces, missing values and schema drift. Exercise duplicate imports, reversions, concurrent jobs, partial failures and rollback against PostgreSQL. Run browser tests for keyboard operation, mobile, citation navigation, local save/import, print and rewind. A future-data canary must disappear from every response, chart extent and brief after rewinding. Keep scheduled upstream smoke checks separate from offline pull-request tests.
