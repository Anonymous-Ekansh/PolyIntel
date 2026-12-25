import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, download, fed, market } from "../jobs/sources";
import { latest, open, publish } from "../jobs/store";
import { curated } from "../src/catalog";
import type { Batch } from "../src/model";

const now = new Date("2022-12-31T15:00Z");
const csv = [
  "KEY,CURRENCY,CURRENCY_DENOM,TIME_PERIOD,OBS_VALUE,OBS_STATUS,NOTE",
  ...["USD", "GBP", "JPY"].map(
    (ccy, i) =>
      `EXR.D.${ccy}.EUR.SP00.A,${ccy},EUR,2022-11-10,${[0.9954, 0.87298, 145.47][i]},A,"field, with comma"`,
  ),
].join("\n");
test("currency keys, status, missing observations and duplicate records", () => {
  assert.deepEqual(market("fx", 2022, csv + "\n" + csv.split("\n")[1], now), [
    ["2022-11-10", "0.9954", "0.87298", "145.47"],
  ]);
  for (const data of [
    csv.replace("USD,EUR", "USD,JPY"),
    csv.replace(",A,", ",M,"),
    csv.split("\n").slice(0, 3).join("\n"),
    csv + "\n" + csv.split("\n")[1].replace("0.9954", "0.5"),
  ])
    assert.throws(() => market("fx", 2022, data, now));
});
test("Treasury XML preserves negative yields, rejects holes and unsafe input", () => {
  const xml =
    "<feed><entry><content><m:properties><d:NEW_DATE>2022-01-04T00:00:00</d:NEW_DATE><d:TC_5YEAR>-0.50</d:TC_5YEAR><d:TC_10YEAR>0.00</d:TC_10YEAR></m:properties></content></entry></feed>";
  assert.deepEqual(market("real", 2022, xml, now), [
    ["2022-01-04", "-0.50", "0.00"],
  ]);
  for (const data of [
    xml.replace("-0.50", ""),
    "<!DOCTYPE test>" + xml,
    xml.replace("2022-01-04", "2023-01-04"),
  ])
    assert.throws(() => market("real", 2022, data, now));
});
test("releases require stable identities and RSS clocks", () => {
  assert.equal(catalog(curated, new Date("2025-01-01")).length, curated.length);
  assert.throws(() => catalog([...curated, curated[0]], new Date()));
  assert.throws(() =>
    fed("<rss><channel><item><title>x</title></item></channel></rss>", now),
  );
});
test("retry after, no retries for forbidden requests and long cooldowns", async () => {
  let calls = 0;
  const delays: number[] = [];
  const run = async (status: number, seconds: string) => {
    calls = 0;
    return download(
      "https://example.invalid",
      async () =>
        ++calls === 1
          ? new Response("", { status, headers: { "retry-after": seconds } })
          : new Response("ok"),
      async (ms) => {
        delays.push(ms);
      },
    );
  };
  assert.equal(await run(429, "3"), "ok");
  assert.deepEqual(delays, [3000]);
  await assert.rejects(run(403, "1"));
  assert.equal(calls, 1);
  await assert.rejects(run(429, "3600"));
  assert.equal(calls, 1);
});
test("immutable revisions, no-op checks, outages, rollback and correction back to original", () => {
  const db = open(":memory:");
  const b: Batch = {
    key: "fx-2022",
    url: "https://example.invalid",
    hash: "test",
    seen: now.toISOString(),
    rows: [["2022-11-10", "0.9954", "0.87298", "145.47"]],
    events: [],
  };
  const a = publish(db, [b], {});
  const retained = publish(
    db,
    [{ ...b, hash: "new" }],
    { fx: "unavailable" },
    a.checked,
  );
  assert.equal(a.version, retained.version);
  assert.equal(retained.errors.fx, "unavailable");
  assert.throws(() => publish(db, [], {}, "wrong"));
  assert.deepEqual(latest(db), retained);
  const revised = publish(
    db,
    [{ ...b, rows: [["2022-11-10", "1", "2", "3"]] }],
    {},
    retained.checked,
  );
  assert.notEqual(a.version, revised.version);
  assert.equal(publish(db, [b], {}, revised.checked).version, a.version);
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM observations").get()?.n,
    2,
  );
  db.close();
});

import { press } from "../jobs/sources";
import { readSeed } from "../jobs/store";
test("Fed archive reconciles by URL across DST and midnight UTC", () => {
  const batches = readSeed()!.batches;
  const index = batches.find((b) => b.key === "press")!.events;
  const feed = batches.find((b) => b.key === "fed")!.events;
  assert(index.length >= 349);
  for (const event of feed)
    assert.equal(index.find((e) => e.url === event.url)?.time, event.time);
  const row = {
    d: "1/24/2024 7:00:00 PM",
    l: "/newsevents/pressreleases/monetary20240124a.htm",
    t: "BTFP",
    pt: "Monetary Policy",
  };
  const [event] = press(JSON.stringify([row]), new Date());
  assert.equal(event.date, "2024-01-24");
  assert.equal(event.time, "2024-01-25T00:00:00.000Z");
  assert.throws(() =>
    press(JSON.stringify([{ ...row, d: "1/24/2024" }]), new Date()),
  );
});
