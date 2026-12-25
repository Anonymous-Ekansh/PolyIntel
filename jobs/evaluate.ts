import { history, rarity, floor } from "../src/analysis";
import { scanAll, type Finding } from "../src/forensics";
import { series, names } from "../src/model";
import { readSeed } from "./store";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

const data = readSeed()!;
const market = history(data);
const lines = scanAll(market);
const all = series.flatMap((s) => lines[s]);
const holdout = all.filter(
  (m) => m.to.day >= "2024-01-01" && m.to.day < "2026-01-01",
);
const marked = (rows: Finding[], threshold = 0.02) =>
  rows.filter(
    (m) =>
      m.score &&
      m.score.count / m.score.n <= threshold &&
      Math.abs(m.change) >= floor(m.key),
  );
function summary(label: string, rows: Finding[]) {
  const n = rows.filter((m) => m.score).length;
  const hits = marked(rows);
  return [
    label,
    n,
    rows.length - n,
    ...[0.01, 0.02, 0.05].map((t) => marked(rows, t).length),
    ((100 * hits.length) / n).toFixed(2) + "%",
    new Set(hits.map((m) => m.to.day)).size,
  ].join(" | ");
}
// Independent backwards rescan of only the prefix available at each observation.
for (const m of holdout) {
  const prefix = market[m.key].filter((p) => p.day <= m.to.day);
  assert.deepEqual(m.score, rarity(m.key, prefix, m));
}
const monthly = new Map<string, number>();
for (const m of holdout) {
  const month = m.to.day.slice(0, 7);
  monthly.set(
    month,
    (monthly.get(month) ?? 0) + Number(m.score?.flag ?? false),
  );
}
const totals = [...monthly.values()].sort((a, b) => a - b);
const report = [
  "# Detector evaluation",
  "",
  "Reproduce with `npm run evaluate`. The command reads the checked-in snapshot and fails on a mismatch with the slower backward scan.",
  "",
  "Input publication `" + data.version + "`.",
  "",
  "Each daily change is ranked by absolute size against the preceding 120 expected intervals of its own series. At least 100 valid changes are required. Ties count against detection. The default allows at most 2% as large, with floors of 5 bp for US yields, 0.50% for FX, 1% for Indian fund NAVs and 3% for crypto. Thresholds were specified before this evaluation in the [engineering plan](technical-design.md).",
  "",
  "Series or period | Eligible | Warm-up | 1% flags | 2% flags | 5% flags | Default rate | Flag dates",
  "--- | ---: | ---: | ---: | ---: | ---: | ---: | ---:",
  summary(
    "Development 2022–23",
    all.filter((m) => m.to.day < "2024-01-01"),
  ),
  summary("Holdout 2024–25", holdout),
  ...series.map((s) =>
    summary(
      names[s] + " · holdout",
      holdout.filter((m) => m.key === s),
    ),
  ),
  "",
  "Across " +
    totals.length +
    " holdout months the default produced " +
    totals[0] +
    "–" +
    totals.at(-1) +
    " flags per month, with a median of " +
    (totals[11] + totals[12]) / 2 +
    ". A simultaneous move in several tenors can produce multiple flags.",
  "",
  "All " +
    holdout.length +
    " holdout scores matched prefix-only recomputation. The archive contains revised data. This checks implementation consistency and alert volume. There are no ground-truth labels for catalysts, so these results cannot establish causal accuracy or trading performance.",
  "",
].join("\n");
writeFileSync("docs/evaluation.md", report);
console.log(report);
