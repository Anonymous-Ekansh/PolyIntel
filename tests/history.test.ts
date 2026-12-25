import test from "node:test";
import assert from "node:assert/strict";
import { readSeed } from "../jobs/store";
import { curated, initialEvent } from "../src/catalog";
import {
  history,
  prev,
  due,
  change,
  reactions,
  impact,
  rarity,
  sample,
  validBook,
} from "../src/analysis";
import { feedOf, series } from "../src/model";
const market = history(readSeed()!);
const event = curated.find((e) => e.id === initialEvent)!;
const moves = reactions(market, event);
test("all source series have unique, consecutive sessions for the verified archive", () => {
  for (const s of series) {
    const line = market[s];
    assert(line.length > 1200);
    for (let i = 1; i < line.length; i++)
      assert.equal(prev(line[i].day, feedOf(s)), line[i - 1].day);
  }
});
test("CPI timing, curve arithmetic and historical rarity", () => {
  assert.equal(moves.BC_10YEAR?.change, -30);
  assert.equal(moves.BC_2YEAR?.change, -27);
  assert.equal(moves.TC_10YEAR?.change, -27);
  assert.deepEqual(rarity("BC_10YEAR", market.BC_10YEAR, moves.BC_10YEAR), {
    n: 120,
    count: 0,
    flag: true,
  });
  assert.equal(moves.USD?.from.day, "2022-11-10");
  assert.equal(moves.USD?.to.day, "2022-11-11");
  assert.equal(moves.USD?.change.toFixed(2), "3.56");
  assert.equal(prev("2022-11-14", "nominal"), "2022-11-10");
});
test("unknown times, ambiguous sampling and missing endpoints yield no modeled move", () => {
  assert.equal(reactions(market, { ...event, time: null }).USD, null);
  assert.equal(
    reactions(market, { ...event, time: "2022-11-10T13:15:00Z" }).USD,
    null,
  );
  assert.equal(
    change(
      "USD",
      { day: "2022-11-09", value: 1 },
      { day: "2022-11-11", value: 1.2 },
    ),
    null,
  );
  assert.equal(impact(sample, { ...moves, USD: null }).net, null);
  assert.equal(
    reactions(
      market,
      curated.find((e) => e.id === "btfp")!,
    ).BC_2YEAR?.from.day,
    "2023-03-10",
  );
});
test("local deadlines, holiday and different DST weeks", () => {
  assert.equal(due(new Date("2026-12-25T23:45Z"), "nominal"), "2026-12-24");
  assert.equal(due(new Date("2024-03-18T22:00Z"), "nominal"), "2024-03-15");
  assert.equal(due(new Date("2024-03-18T22:31Z"), "nominal"), "2024-03-18");
});
test("USD duration, foreign cash conversion and scenario scaling", () => {
  assert(validBook(sample));
  assert(!validBook([{ ...sample[0], usd: -1 }]));
  const p = impact(sample, moves);
  assert.equal(p.total, 100000);
  assert.equal(p.exposed, 85000);
  assert.equal(p.entries[0].delta, 960);
  assert.equal(p.net!, -impact(sample, moves, -1).net!);
  const gbp = impact([{ factor: "GBP", usd: 10000, duration: 0 }], moves);
  assert(
    Math.abs(gbp.net! - 10000 * (1.0308 / 0.87538 / (0.9954 / 0.87298) - 1)) <
      1e-7,
  );
});

import { relevance } from "../src/relevance";
test("event channels are independent of price changes and preserve unlinked holdings", () => {
  assert.equal(relevance(event, sample).linkedUSD, 65000);
  const uk = curated.find((e) => e.id === "uk-growth")!;
  assert.equal(relevance(uk, sample).linkedUSD, 0);
  assert.equal(
    relevance(uk, [{ usd: 400, factor: "GBP", duration: 0 }]).linkedUSD,
    400,
  );
});
