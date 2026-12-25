import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  download,
  fed,
  market,
  press,
} from "../jobs/sources";
import { align, coinPrices, nav } from "../jobs/assets";
import { latest, open, publish, readSeed } from "../jobs/store";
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
  assert.equal(catalog(curated, new Date("2026-01-01")).length, curated.length);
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
test("oversized downloads are refused without a retry", async () => {
  let calls = 0;
  await assert.rejects(
    download(
      "https://example.invalid",
      async () => {
        calls++;
        return new Response("0123456789");
      },
      async () => {},
      4,
    ),
    /Payload too large/,
  );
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

const fund = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    meta: {
      scheme_code: 120716,
      isin_growth: "INF789F01XA0",
      scheme_name: "UTI Nifty 50 Index Fund - Direct Plan - Growth",
    },
    data: [
      { date: "10-11-2022", nav: "100.5" },
      { date: "11-11-2022", nav: "101.2" },
    ],
    ...overrides,
  });
test("MFapi NAV parsing checks scheme identity, Indian sessions and dates", () => {
  const parsed = nav(fund(), "NIFTY50", new Date("2022-11-12T12:00:00Z"));
  assert.deepEqual([...parsed.entries()], [
    ["2022-11-10", "100.5"],
    ["2022-11-11", "101.2"],
  ]);
  // The Sunday fiscal-year valuation is skipped, not treated as a session.
  const withSunday = nav(
    fund({
      data: [
        { date: "10-11-2022", nav: "100.5" },
        { date: "31-03-2024", nav: "150.0" },
      ],
    }),
    "NIFTY50",
    new Date("2024-04-02T12:00:00Z"),
  );
  assert.deepEqual([...withSunday.keys()], ["2022-11-10"]);
  for (const body of [
    fund({ meta: { scheme_code: 1, isin_growth: "INF789F01XA0", scheme_name: "UTI Nifty 50 Index Fund - Direct Plan - Growth" } }),
    fund({ meta: { scheme_code: 120716, isin_growth: "WRONG", scheme_name: "UTI Nifty 50 Index Fund - Direct Plan - Growth" } }),
    fund({ meta: { scheme_code: 120716, isin_growth: "INF789F01XA0", scheme_name: "UTI Nifty 50 Index Fund - Regular Plan - Growth" } }),
    fund({ data: [{ date: "12-11-2022", nav: "100" }] }),
    fund({ data: [{ date: "15-11-2022", nav: "100" }] }),
    fund({ data: [{ date: "10-11-2022", nav: "0" }] }),
    fund({
      data: [
        { date: "10-11-2022", nav: "100" },
        { date: "10-11-2022", nav: "101" },
      ],
    }),
  ])
    assert.throws(() => nav(body, "NIFTY50", new Date("2022-11-12T12:00:00Z")));
});
test("crypto prices keep the UTC observation date and drop unpublished fixes", () => {
  const body = JSON.stringify({
    data: [
      { asset: "btc", time: "2024-04-21T00:00:00.000000000Z", PriceUSD: "64968.192619813" },
      { asset: "eth", time: "2024-04-21T00:00:00.000000000Z", PriceUSD: "3147.65961542957" },
      { asset: "btc", time: "2024-04-22T00:00:00.000000000Z", PriceUSD: "66944.5960911748" },
      { asset: "eth", time: "2024-04-22T00:00:00.000000000Z", PriceUSD: "3205.79751431911" },
      { asset: "btc", time: "2024-04-23T00:00:00.000000000Z", PriceUSD: "66385.3002919345" },
      { asset: "eth", time: "2024-04-23T00:00:00.000000000Z", PriceUSD: "3217.77177995324" },
    ],
  });
  const [btc, eth] = coinPrices(body, new Date("2024-04-23T09:00:00Z"));
  assert.deepEqual([...btc.keys()], ["2024-04-21", "2024-04-22"]);
  assert.deepEqual([...eth.keys()], ["2024-04-21", "2024-04-22"]);
  assert.equal(btc.get("2024-04-22"), "66944.5960911748");
  for (const bad of [
    JSON.stringify({ next_page_url: "https://example.invalid/page=2", data: [{ asset: "btc", time: "2024-04-21T00:00:00Z", PriceUSD: "1" }] }),
    JSON.stringify({ data: [{ asset: "btc", time: "2024-04-21T00:00:01Z", PriceUSD: "1" }] }),
    JSON.stringify({ data: [{ asset: "btc", time: "2024-04-21T00:00:00Z", PriceUSD: "0" }] }),
    JSON.stringify({ data: [{ asset: "sol", time: "2024-04-21T00:00:00Z", PriceUSD: "1" }] }),
    JSON.stringify({
      data: [
        { asset: "btc", time: "2024-04-21T00:00:00Z", PriceUSD: "1" },
        { asset: "btc", time: "2024-04-21T00:00:00Z", PriceUSD: "2" },
      ],
    }),
  ])
    assert.throws(() => coinPrices(bad, new Date("2024-04-23T09:00:00Z")));
});
test("asset alignment trims partial trailing days and rejects holes", () => {
  const map = (days: string[], start: number) =>
    new Map(days.map((day, i) => [day, String(start + i)]));
  const rows = align("crypto", [
    map(["2022-01-01", "2022-01-02"], 10),
    map(["2022-01-01", "2022-01-02"], 20),
  ]);
  assert.deepEqual(rows, [
    ["2022-01-01", "10", "20"],
    ["2022-01-02", "11", "21"],
  ]);
  // One asset published the next day before the other: keep complete sessions.
  assert.deepEqual(
    align("crypto", [
      map(["2022-01-01", "2022-01-02", "2022-01-03"], 10),
      map(["2022-01-01", "2022-01-02"], 20),
    ]),
    rows,
  );
  assert.throws(() =>
    align("crypto", [
      map(["2022-01-01", "2022-01-03"], 10),
      map(["2022-01-01", "2022-01-03"], 20),
    ]),
  );
  assert.throws(() =>
    align("crypto", [
      map(["2022-01-01", "2022-01-02", "2022-01-03"], 10),
      map(["2022-01-01", "2022-01-03"], 20),
    ]),
    /Incomplete asset row on 2022-01-02/,
  );
  assert.throws(() =>
    align("crypto", [
      map(["2022-01-02", "2022-01-03"], 10),
      map(["2022-01-02", "2022-01-03"], 20),
    ]),
    /Incomplete crypto coverage/,
  );
  assert.throws(
    () =>
      align(
        "crypto",
        [
          map(["2022-01-01", "2022-01-02"], 10),
          map(["2022-01-01", "2022-01-02"], 20),
        ],
        {
          key: "crypto",
          url: "",
          hash: "",
          seen: now.toISOString(),
          rows: [["2021-12-31", "1", "2"]],
          events: [],
        },
      ),
    /Previously published observation missing/,
  );
  // India must start on its first 2022 trading session.
  assert.throws(() =>
    align("india", [
      map(["2022-01-04", "2022-01-05"], 10),
      map(["2022-01-04", "2022-01-05"], 20),
    ]),
  );
  assert.equal(
    align("india", [
      map(["2022-01-03", "2022-01-04"], 10),
      map(["2022-01-03", "2022-01-04"], 20),
    ]).length,
    2,
  );
});
