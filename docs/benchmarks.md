# Measured benchmarks

Reproduce with `npm run build && npm run benchmark`. The script measures the
active data source, prints medians after warm-up, and starts a local
production server on port 3199 (override with `BENCH_PORT`) for HTTP timings.
Absolute timings depend on the machine; use them to spot slow paths and
regressions, not to compare across hardware.

- Measured: 2026-12-25T10:09:36.282Z
- Node: v26.13.0 (darwin arm64)
- CPU: Apple M1
- Snapshot: local SQLite publication `4cc37264cb46`, checked 2026-12-25T09:02:53.373Z
- Dataset: 20 batches, 6,807 rows, 18,602 values

## In-process operations

| Operation | Call | Median |
| --- | --- | ---: |
| Build 14 aligned markets from raw batches | `history(snapshot)` | 2.74 ms |
| Detect changes and rarity across all series | `scanAll(market)` | 79.6 ms |
| Compare 120 paired dates against a peer | `compare(BC_10YEAR, TC_10YEAR)` | 0.491 ms |
| Find four historical analogues for the CPI move | `analogues(...)` | 0.041 ms |
| Check nearby releases and timing | `evidence(cpi, events)` | 0.060 ms |
| Recompute 1,000 holdout scores from prefixes | `rarity(prefix)` | 498.2 ms |
| Project the cursor into a serialized replay view | `project(desk, at, false)` | 4.84 ms |
| Read the active snapshot (parsed JSON or SQLite) | `readDesk()` | 6.57 ms |

The projected replay view for 10 November 2022 holds 3,223 daily points and serializes to 150 KiB of JSON before HTTP compression.

## Production server responses

| Route | Status | Median response | Body |
| --- | ---: | ---: | ---: |
| `/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR` | 200 | 44.6 ms | 239 KiB |
| `/investigate?day=2024-04-21&time=23:59&symbol=BTC&peer=ETH&event=btc-halving` | 200 | 78.7 ms | 513 KiB |
| `/?view=Briefing` | 200 | 60.0 ms | 723 KiB |

Body sizes are decompressed bytes as received by the client. Next.js compresses HTML responses on the wire.

## Notes

- Cold start includes parsing the bundled archive or reading the latest SQLite publication. Warm runs reuse the operating system file cache.
- `scanAll` is deterministic and prefix-only. The evaluation job independently verifies every holdout score; see [evaluation.md](evaluation.md).
- HTTP medians are single-request sequential timings on loopback. No concurrent load test is claimed.
