// Measures core analysis and server operations on the active data source.
// Reproduce with: npm run build && npm run benchmark
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { cpus, platform, arch } from "node:os";
import { performance } from "node:perf_hooks";
import { readDesk } from "../src/read";
import { history, rarity } from "../src/analysis";
import { analogues, compare, evidence, scanAll } from "../src/forensics";
import { cursor, project } from "../src/replay";

function measure(fn: () => unknown, runs = 15, warmup = 3) {
  for (let i = 0; i < warmup; i++) fn();
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const at = (p: number) => times[Math.min(times.length - 1, Math.floor(p * times.length))];
  return {
    median: at(0.5),
    min: times[0],
    p95: at(0.95),
    max: times[times.length - 1],
  };
}
const ms = (n: number) => (n < 1 ? n.toFixed(3) : n < 10 ? n.toFixed(2) : n.toFixed(1));

async function main() {
const desk = readDesk()!;
const snapshot = desk.snapshot;
const rows = snapshot.batches.reduce((n, b) => n + b.rows.length, 0);
const values = snapshot.batches.reduce(
  (n, b) => n + b.rows.reduce((m, r) => m + r.length - 1, 0),
  0,
);
const market = history(snapshot);
const lines = scanAll(market);
const cpi = lines.BC_10YEAR.find((m) => m.to.day === "2022-11-10")!;
const at = cursor("2022-11-10", "23:59");
const view = project(desk, at, false);
const holdout = Object.values(lines)
  .flat()
  .filter((m) => m.to.day >= "2024-01-01" && m.to.day < "2026-01-01" && m.score)
  .slice(0, 1000);

const results: [string, string, number][] = [
  [
    "Build 14 aligned markets from raw batches",
    "history(snapshot)",
    measure(() => history(snapshot), 15, 3).median,
  ],
  [
    "Detect changes and rarity across all series",
    "scanAll(market)",
    measure(() => scanAll(market), 10, 2).median,
  ],
  [
    "Compare 120 paired dates against a peer",
    "compare(BC_10YEAR, TC_10YEAR)",
    measure(() => compare("BC_10YEAR", "TC_10YEAR", lines, "2022-11-10"), 50, 5).median,
  ],
  [
    "Find four historical analogues for the CPI move",
    "analogues(...)",
    measure(() => analogues(lines.BC_10YEAR, cpi), 100, 10).median,
  ],
  [
    "Check nearby releases and timing",
    "evidence(cpi, events)",
    measure(() => evidence(cpi, desk.events), 100, 10).median,
  ],
  [
    "Recompute 1,000 holdout scores from prefixes",
    "rarity(prefix)",
    measure(
      () =>
        holdout.forEach((m) =>
          rarity(m.key, market[m.key].filter((p) => p.day <= m.to.day), m),
        ),
      3,
      1,
    ).median,
  ],
  [
    "Project the cursor into a serialized replay view",
    "project(desk, at, false)",
    measure(() => project(desk, at, false), 10, 2).median,
  ],
  [
    "Read the active snapshot (parsed JSON or SQLite)",
    "readDesk()",
    measure(() => readDesk(), 7, 2).median,
  ],
];
const viewBytes = Buffer.byteLength(JSON.stringify(view));
const viewRows = Object.values(view.market).reduce((n, l) => n + l.length, 0);

type HttpResult = { route: string; status: number; bytes: number; ms: number }[];
let http: HttpResult | null = null;
let child: ChildProcess | null = null;
if (existsSync(".next/BUILD_ID") && process.env.BENCH_HTTP !== "0") {
  const port = Number(process.env.BENCH_PORT || 3199);
  const url = `http://127.0.0.1:${port}`;
  child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { stdio: "ignore" },
  );
  try {
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        ready = (await fetch(url + "/investigate", { redirect: "manual" })).status < 500;
      } catch {
        ready = false;
      }
    }
    if (ready) {
      const routes = [
        "/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR",
        "/investigate?day=2024-04-21&time=23:59&symbol=BTC&peer=ETH&event=btc-halving",
        "/?view=Briefing",
      ];
      http = [];
      for (const route of routes) {
        for (let i = 0; i < 2; i++) await (await fetch(url + route)).arrayBuffer();
        const times: number[] = [];
        let bytes = 0;
        let status = 0;
        for (let i = 0; i < 7; i++) {
          const start = performance.now();
          const res = await fetch(url + route);
          status = res.status;
          const body = await res.arrayBuffer();
          times.push(performance.now() - start);
          bytes = body.byteLength;
        }
        times.sort((a, b) => a - b);
        http.push({ route, status, bytes, ms: times[3] });
      }
    }
  } finally {
    child.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
  }
}

const cpu = cpus()[0]?.model ?? "unknown CPU";
const linesOut = [
  "# Measured benchmarks",
  "",
  "Reproduce with `npm run build && npm run benchmark`. The script measures the",
  "active data source, prints medians after warm-up, and starts a local",
  "production server on port 3199 (override with `BENCH_PORT`) for HTTP timings.",
  "Absolute timings depend on the machine; use them to spot slow paths and",
  "regressions, not to compare across hardware.",
  "",
  `- Measured: ${new Date().toISOString()}`,
  `- Node: ${process.version} (${platform()} ${arch()})`,
  `- CPU: ${cpu}`,
  `- Snapshot: ${desk.offline ? "bundled archive" : "local SQLite publication"} \`${snapshot.version.slice(0, 12)}\`, checked ${snapshot.checked}`,
  `- Dataset: ${snapshot.batches.length} batches, ${rows.toLocaleString("en-US")} rows, ${values.toLocaleString("en-US")} values`,
  "",
  "## In-process operations",
  "",
  "| Operation | Call | Median |",
  "| --- | --- | ---: |",
  ...results.map(
    ([label, call, value]) =>
      `| ${label} | \`${call}\` | ${ms(value)} ms |`,
  ),
  "",
  `The projected replay view for 10 November 2022 holds ${viewRows.toLocaleString("en-US")} daily points and serializes to ${(viewBytes / 1024).toFixed(0)} KiB of JSON before HTTP compression.`,
  "",
];
if (http) {
  linesOut.push(
    "## Production server responses",
    "",
    "| Route | Status | Median response | Body |",
    "| --- | ---: | ---: | ---: |",
    ...http.map(
      (r) =>
        `| \`${r.route}\` | ${r.status} | ${ms(r.ms)} ms | ${(r.bytes / 1024).toFixed(0)} KiB |`,
    ),
    "",
    "Body sizes are decompressed bytes as received by the client. Next.js compresses HTML responses on the wire.",
    "",
  );
} else {
  linesOut.push(
    "## Production server responses",
    "",
    "Skipped: `.next/BUILD_ID` was not present or `BENCH_HTTP=0` was set. Run `npm run build` first.",
    "",
  );
}
linesOut.push(
  "## Notes",
  "",
  "- Cold start includes parsing the bundled archive or reading the latest SQLite publication. Warm runs reuse the operating system file cache.",
  "- `scanAll` is deterministic and prefix-only. The evaluation job independently verifies every holdout score; see [evaluation.md](evaluation.md).",
  "- HTTP medians are single-request sequential timings on loopback. No concurrent load test is claimed.",
  "",
);
const report = linesOut.join("\n");
writeFileSync("docs/benchmarks.md", report);
console.log(report);
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
