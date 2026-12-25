import test from "node:test";
import assert from "node:assert/strict";
import { curated, initialEvent } from "../src/catalog";
import { series } from "../src/model";
import {
  change,
  due,
  floor,
  impact,
  rank,
  reaction,
  sample,
  validBook,
  type Moves,
  type Point,
} from "../src/analysis";

const cpi = curated.find((e) => e.id === initialEvent)!;
const move = (
  change: number,
  from = "2024-01-01",
  to = "2024-01-02",
  fromValue = 1,
  toValue = 2,
) => ({
  from: { day: from, value: fromValue },
  to: { day: to, value: toValue },
  change,
});
const empty = () =>
  Object.fromEntries(series.map((k) => [k, null])) as Moves;

test("rarity floors and the 2% rule apply to every market", () => {
  assert.equal(floor("BTC"), 3);
  assert.equal(floor("NIFTY50"), 1);
  assert.equal(floor("USD"), 0.5);
  assert.equal(floor("BC_10YEAR"), 5);
  assert.equal(floor("TC_5YEAR"), 5);
  assert.equal(rank("BC_10YEAR", 4.99, 0, 120)?.flag, false);
  assert.equal(rank("BC_10YEAR", 5, 0, 120)?.flag, true);
  assert.equal(rank("USD", 0.49, 0, 120)?.flag, false);
  assert.equal(rank("USD", 0.5, 0, 120)?.flag, true);
  assert.equal(rank("NIFTY50", 0.99, 0, 120)?.flag, false);
  assert.equal(rank("NIFTY50", 1, 0, 120)?.flag, true);
  assert.equal(rank("BTC", 2.99, 0, 120)?.flag, false);
  assert.equal(rank("BTC", 3, 0, 120)?.flag, true);
  // Ties count against detection. 3 of 120 is 2.5%, above the 2% ceiling.
  assert.equal(rank("BTC", 10, 2, 120)?.flag, true);
  assert.equal(rank("BTC", 10, 3, 120)?.flag, false);
  assert.equal(rank("BTC", 10, 0, 99), null);
});

test("changes use basis points for yields and simple returns elsewhere", () => {
  const a = { day: "2022-11-09", value: 4.0 };
  const b = { day: "2022-11-10", value: 3.82 };
  assert.equal(change("BC_10YEAR", a, b)?.change, -18);
  assert.equal(
    change("USD", { day: "2022-11-09", value: 0.9954 }, { day: "2022-11-10", value: 1.0308 })
      ?.change.toFixed(4),
    "3.5564",
  );
  assert.equal(
    change("USD", { day: "2022-11-09", value: 1 }, { day: "2022-11-11", value: 1.2 }),
    null,
  );
  assert.equal(change("USD", { day: "2022-11-09", value: 1 }), null);
});

test("reactions bracket publication times and refuse ambiguous windows", () => {
  const line: Point[] = [
    { day: "2022-11-09", value: 100 },
    { day: "2022-11-10", value: 102 },
    { day: "2022-11-11", value: 104 },
  ];
  const at = (time: string) => ({ ...cpi, time });
  // 08:30 ET is before the 15:20-15:40 New York sample.
  const before = reaction("BC_10YEAR", line, at("2022-11-10T13:30:00Z"));
  assert.equal(before?.from.day, "2022-11-09");
  assert.equal(before?.to.day, "2022-11-10");
  assert.equal(before?.change, 200);
  // 15:30 ET sits inside the sampling window.
  assert.equal(reaction("BC_10YEAR", line, at("2022-11-10T20:30:00Z")), null);
  // 16:00 ET is after the sample and maps to the next session.
  const after = reaction("BC_10YEAR", line, at("2022-11-10T21:00:00Z"));
  assert.equal(after?.from.day, "2022-11-10");
  assert.equal(after?.to.day, "2022-11-11");
  assert.equal(after?.change, 200);
  // FX samples 14:00-14:25 Frankfurt (13:00-13:25 UTC in November).
  assert.equal(reaction("USD", line, at("2022-11-10T13:15:00Z")), null);
  const fx = reaction("USD", line, at("2022-11-10T13:30:00Z"));
  assert.equal(fx?.from.day, "2022-11-10");
  assert.equal(fx?.to.day, "2022-11-11");
  assert.equal(fx?.change.toFixed(4), "1.9608");
  assert.equal(reaction("USD", line, { ...cpi, time: null }), null);
});

test("scenario arithmetic covers duration, FX crosses, India and crypto", () => {
  const moves = empty();
  moves.BC_10YEAR = move(-30, "2024-01-01", "2024-01-02", 4, 3.7);
  const bond = impact([{ factor: "BC_10YEAR", usd: 40000, duration: 8 }], moves);
  assert.equal(bond.entries[0].delta, 960);
  assert.equal(bond.net, 960);
  assert.equal(bond.exposed, 40000);

  const fx = empty();
  fx.USD = move(10, "2024-01-01", "2024-01-02", 1, 1.1);
  fx.GBP = move(10, "2024-01-01", "2024-01-02", 0.8, 0.88);
  fx.JPY = move(0, "2024-01-01", "2024-01-02", 160, 160);
  const cash = impact(
    [
      { factor: "GBP", usd: 1000, duration: 0 },
      { factor: "JPY", usd: 1000, duration: 0 },
      { factor: "Cash", usd: 500, duration: 0 },
      { factor: "EUR", usd: 1000, duration: 0 },
    ],
    fx,
  );
  // EUR/GBP rose 10% while EUR/USD rose 10%, so USD per GBP is unchanged.
  assert.equal(cash.entries[0].delta, 0);
  assert(Math.abs(cash.entries[1].delta! - 100) < 1e-9);
  assert.equal(cash.entries[2].delta, 0);
  assert(Math.abs(cash.entries[3].delta! - 100) < 1e-9);
  assert.equal(cash.exposed, 3000);

  const assets = empty();
  assets.NIFTY50 = move(1.5);
  assets.BTC = move(-3);
  const book = impact(
    [
      { factor: "NIFTY50", usd: 5000, duration: 0 },
      { factor: "BTC", usd: 2000, duration: 0 },
    ],
    assets,
  );
  assert.equal(book.entries[0].delta, 75);
  assert.equal(book.entries[1].delta, -60);
  assert.equal(book.net, 15);

  // Asynchronous dates in a cross prevent the conversion.
  const late = { ...fx, GBP: move(10, "2024-01-02", "2024-01-03", 0.8, 0.88) };
  assert.equal(
    impact([{ factor: "GBP", usd: 1000, duration: 0 }], late).net,
    null,
  );

  // A missing leg suppresses the total but keeps the priced positions.
  const partial = impact(sample, { ...moves, USD: null });
  assert.equal(partial.net, null);
  assert.equal(partial.entries.find((p) => p.factor === "EUR")?.delta, null);
  assert.equal(partial.exposed, 40000);
});

test("half and reverse scenarios scale contributions, not the book", () => {
  const moves = empty();
  moves.BC_10YEAR = move(-30, "2024-01-01", "2024-01-02", 4, 3.7);
  moves.USD = move(3.56);
  const positions = [
    { factor: "BC_10YEAR" as const, usd: 40000, duration: 8 },
    { factor: "EUR" as const, usd: 20000, duration: 0 },
  ];
  const full = impact(positions, moves);
  const half = impact(positions, moves, 0.5);
  const reverse = impact(positions, moves, -1);
  assert.equal(full.total, 60000);
  assert.equal(half.entries[0].delta, full.entries[0].delta! / 2);
  assert.equal(reverse.entries[0].delta, -full.entries[0].delta!);
  assert.equal(reverse.total, full.total);
  assert.equal(reverse.net, -full.net!);
});

test("portfolio validation rejects malformed or unsafe books", () => {
  assert(validBook(sample));
  assert(validBook([]));
  for (const bad of [
    null,
    "book",
    [{ ...sample[0], usd: 0 }],
    [{ ...sample[0], usd: Number.NaN }],
    [{ ...sample[0], usd: 1e13 }],
    [{ ...sample[0], factor: "GOLD", duration: 8 }],
    [{ factor: "BC_10YEAR", usd: 1000, duration: 0 }],
    [{ factor: "BC_10YEAR", usd: 1000, duration: 51 }],
    [{ factor: "EUR", usd: 1000, duration: -1 }],
    Array.from({ length: 31 }, () => sample[0]),
  ])
    assert.equal(validBook(bad), false, JSON.stringify(bad)?.slice(0, 80));
});

test("publication deadlines use each market clock", () => {
  assert.equal(due(new Date("2026-12-25T00:00:00Z"), "crypto"), "2026-12-24");
  assert.equal(due(new Date("2026-12-25T23:59:00Z"), "crypto"), "2026-12-24");
  // 06:00 IST is 00:30 UTC. Before it, the 9 January session is still held.
  assert.equal(due(new Date("2024-01-10T00:25:00Z"), "india"), "2024-01-08");
  assert.equal(due(new Date("2024-01-10T00:30:00Z"), "india"), "2024-01-09");
  // 16:45 Frankfurt is 15:45 UTC in January.
  assert.equal(due(new Date("2024-01-10T15:44:00Z"), "fx"), "2024-01-09");
  assert.equal(due(new Date("2024-01-10T15:45:00Z"), "fx"), "2024-01-10");
});
