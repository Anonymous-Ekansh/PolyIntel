import test from "node:test";
import assert from "node:assert/strict";
import { loadDesk, readDesk } from "../src/read";
import { cursor, project } from "../src/replay";
import { floor, history, rarity, reactions } from "../src/analysis";
import {
  analogues,
  compare,
  evidence,
  scan,
  scanAll,
} from "../src/forensics";
import { initialEvent } from "../src/catalog";
import { instant } from "../src/time";
import { open, publish, latest, readSeed } from "../jobs/store";

const desk = loadDesk();
const market = history(readSeed()!);
const lines = scanAll(market);
const cpi = lines.BC_10YEAR.find((m) => m.to.day === "2022-11-10")!;
test("large release day keeps its prior-only baseline, even after a future spike", () => {
  assert.deepEqual(cpi.score, { flag: true, count: 0, n: 120 });
  const early = market.BC_10YEAR.filter((p) => p.day <= cpi.to.day);
  assert.deepEqual(
    scan("BC_10YEAR", [...early, { day: "2022-11-14", value: 999 }]).at(-2),
    cpi,
  );
  assert(
    analogues(lines.BC_10YEAR, cpi).every(
      (p) => p.to.day < cpi.to.day && p.change < 0,
    ),
  );
  const flat = early.map((p) => ({ ...p, value: 1 }));
  assert.equal(scan("BC_10YEAR", flat).at(-1)?.score?.count, 120);
  assert.throws(() => scan("BC_10YEAR", [flat[0], flat[0]]));
});
test("session gaps consume baseline slots without creating multi-session moves", () => {
  const sparse = market.BC_2YEAR.slice(0, 260).filter(
    (_, i) => i < 160 || i > 173,
  );
  for (const m of scan("BC_2YEAR", sparse).slice(-10))
    assert.deepEqual(m.score, rarity("BC_2YEAR", sparse, m));
});
test("time-ordered evidence rejects the same-date ECB interpretation", () => {
  const fx = lines.USD.find((m) => m.to.day === cpi.to.day)!;
  function timing(m: typeof cpi) {
    return evidence(m, desk.events).entries.find(
      (x) => x.event.id === initialEvent,
    )?.timing;
  }
  assert.equal(timing(cpi), "Inside interval");
  assert.equal(timing(fx), "After interval");
  assert.equal(
    timing(lines.USD.find((m) => m.to.day === "2022-11-11")!),
    "Inside interval",
  );
});
test("paired changes respect both endpoints, exclude focal day, and refuse degenerate windows", () => {
  const result = compare("BC_10YEAR", "USD", lines, "2022-11-14");
  assert.equal(result.current, null);
  assert(result.recent.fit && result.recent.excluded > 0);
  assert(result.recent.rows.every((p) => p.day < "2022-11-14"));
  assert(result.previous.rows[0].day < result.recent.rows.at(-1)!.day);
  const constant = {
    ...lines,
    USD: lines.USD.map((m) => ({ ...m, change: 0 })),
  };
  assert.equal(
    compare("BC_10YEAR", "USD", constant, "2022-11-14").recent.fit,
    null,
  );
  const coupled = {
    ...lines,
    BC_2YEAR: lines.BC_10YEAR.map((m) => ({ ...m, change: 2 * m.change + 3 })),
  };
  const r = compare("BC_10YEAR", "BC_2YEAR", coupled, "2022-11-10");
  assert.equal(r.recent.fit?.r, 1);
  assert(Math.abs(r.residual!) < 1e-9);
});
test("replay gates release, FX references and yields separately", () => {
  const at = (h: string) => project(desk, cursor("2022-11-10", h), false);
  assert(!at("08:29").events.some((e) => e.id === initialEvent));
  assert(at("08:30").events.some((e) => e.id === initialEvent));
  assert.equal(at("10:44").market.USD.at(-1)?.day, "2022-11-09");
  assert.equal(at("10:45").market.USD.at(-1)?.day, "2022-11-10");
  assert.equal(at("18:29").market.BC_2YEAR.at(-1)?.day, "2022-11-09");
  assert.equal(at("18:30").market.BC_2YEAR.at(-1)?.day, "2022-11-10");
  assert(
    !project(desk, cursor("2024-03-19", "23:59"), false).events.some(
      (e) => e.id === "boj-2024",
    ),
  );
  assert.equal(instant("2024-03-20", "14:00"), "2024-03-20T18:00:00.000Z");
  assert.throws(() => cursor("2022-13-31", "06:00"));
});
test("crypto fixes and Indian NAVs respect their own publication clocks", () => {
  const at = (day: string, hour: string) => project(desk, cursor(day, hour), false);
  // A crypto row for day D is fixed at 00:00 UTC on D+1.
  assert.equal(at("2024-01-11", "18:59").market.BTC.at(-1)?.day, "2024-01-10");
  assert.equal(at("2024-01-11", "19:00").market.BTC.at(-1)?.day, "2024-01-11");
  // Indian fund NAVs are held until 06:00 IST after the session.
  assert.equal(at("2024-01-10", "19:29").market.NIFTY50.at(-1)?.day, "2024-01-09");
  assert.equal(at("2024-01-10", "19:30").market.NIFTY50.at(-1)?.day, "2024-01-10");
  // The 00:00 UTC fix on 20 April precedes the halving, so the halving belongs
  // to the change from the 20 April fix to the 21 April fix.
  const halving = desk.events.find((e) => e.id === "btc-halving")!;
  const move = reactions(market, halving).BTC!;
  assert.equal(move.from.day, "2024-04-20");
  assert.equal(move.to.day, "2024-04-21");
  assert.equal(move.change.toFixed(3), "0.093");
  const finding = lines.BTC.find((m) => m.to.day === "2024-04-21")!;
  assert.equal(finding.change, move.change);
  assert.equal(
    evidence(finding, desk.events).entries.find(
      (x) => x.event.id === "btc-halving",
    )?.timing,
    "Inside interval",
  );
  // The session ending 20 April sampled nine minutes before the halving.
  const earlier = lines.BTC.find((m) => m.to.day === "2024-04-20")!;
  assert.equal(
    evidence(earlier, desk.events).entries.find(
      (x) => x.event.id === "btc-halving",
    )?.timing,
    "After interval",
  );
  // A midday UTC event maps to the next daily change, not the same date.
  const midday = reactions(market, {
    ...halving,
    id: "btc-midday",
    time: "2024-04-20T12:00:00Z",
  }).BTC!;
  assert.equal(midday.from.day, "2024-04-20");
  assert.equal(midday.to.day, "2024-04-21");
  // An Indian summary after the 15:00-16:00 IST window maps to the next session.
  const repo = desk.events.find((e) => e.id === "india-repo")!;
  const bank = reactions(market, repo).BANK!;
  assert.equal(bank.from.day, "2025-06-06");
  assert.equal(bank.to.day, "2025-06-09");
  const bankFinding = lines.BANK.find((m) => m.to.day === "2025-06-09")!;
  assert.equal(bankFinding.change, bank.change);
  assert.equal(
    evidence(bankFinding, desk.events).entries.find(
      (x) => x.event.id === "india-repo",
    )?.timing,
    "Inside interval",
  );
  const sameDay = lines.BANK.find((m) => m.to.day === "2025-06-06")!;
  assert.equal(
    evidence(sameDay, desk.events).entries.find(
      (x) => x.event.id === "india-repo",
    )?.timing,
    "After interval",
  );
});
test("date-only releases enter the pipeline on the next calendar day", () => {
  const cut = (day: string, hour: string) =>
    project(desk, cursor(day, hour), false);
  assert(!cut("2022-09-23", "23:59").events.some((e) => e.id === "uk-growth"));
  assert(cut("2022-09-24", "09:00").events.some((e) => e.id === "uk-growth"));
});
test("every detected flag clears its market floor and rarity ceiling", () => {
  for (const m of Object.values(lines).flat()) {
    if (!m.score?.flag) continue;
    assert(m.score.n >= 100 && m.score.count / m.score.n <= 0.02);
    assert(Math.abs(m.change) >= floor(m.key), m.key + " " + m.to.day);
  }
});
test("cross-market comparison using shared sampled dates", () => {
  const crypto = compare("BTC", "ETH", lines, "2024-04-21");
  assert.equal(crypto.recent.rows.length, 60);
  assert(crypto.current && crypto.current.y === lines.BTC.find((m) => m.to.day === "2024-04-21")?.change);
  assert(crypto.recent.fit && crypto.recent.fit.r > 0.7);
  const india = compare("BANK", "NIFTY50", lines, "2025-06-06");
  assert(india.recent.fit && india.recent.rows.every((p) => p.day !== "2025-06-06"));
  assert(india.previous.rows.at(-1)!.day < india.recent.rows[0].day);
});
test("future release and price canaries leave the entire serialized projection unchanged", () => {
  const cutoff = cursor("2022-11-10", "08:29");
  const tampered = structuredClone(desk);
  tampered.events.find((e) => e.id === initialEvent)!.title = "FUTURE";
  for (const b of tampered.snapshot.batches) {
    b.hash = "future";
    for (const row of b.rows) if (row[0] >= "2022-11-10") row[1] = "987654";
  }
  assert.deepEqual(
    project(desk, cutoff, false),
    project(tampered, cutoff, false),
  );
  assert.equal(readDesk(cutoff.toISOString()), null);
  assert.throws(() => project(desk, cutoff, true));
});
test("strict capture selects the historical database manifest across revisions", () => {
  const db = open(":memory:");
  const batch = desk.snapshot.batches.find((b) => b.key === "nominal-2022")!;
  const v1 = publish(db, [batch], {});
  db.exec("UPDATE checks SET checked='2025-01-01T00:00:00.000Z'");
  const v2 = publish(
    db,
    [{ ...batch, rows: batch.rows.slice(1) }],
    {},
    "2025-01-01T00:00:00.000Z",
  );
  assert.notEqual(v1.version, v2.version);
  assert.equal(latest(db, "2025-01-02T00:00:00.000Z")?.version, v1.version);
  db.close();
});
