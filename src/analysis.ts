import {
  fields,
  series,
  feedOf,
  shift,
  clock,
  zone,
  dayAt,
  type Feed,
  type Series,
  type Snapshot,
  type News,
} from "./model";

// Explicit weekday exceptions reconciled to the source archives. Unknown weekday
// gaps beyond coverage remain missing rather than silently lengthening a return.
const exceptions = {
  us: [
    "01-17 02-21 04-15 05-30 06-20 07-04 09-05 10-10 11-11 11-24 12-26",
    "01-02 01-16 02-20 05-29 06-19 07-04 09-04 10-09 11-23 12-25",
    "01-01 01-15 02-19 03-29 05-27 06-19 07-04 09-02 10-14 11-11 11-28 12-25",
    "01-01 01-20 02-17 04-18 05-26 06-19 07-04 09-01 10-13 11-11 11-27 12-25",
    "01-01 01-19 02-16 05-25 06-19 07-03 09-07 10-12 11-11 11-26 12-25",
  ],
  fx: [
    "04-15 04-18 12-26",
    "04-07 04-10 05-01 12-25 12-26",
    "01-01 03-29 04-01 05-01 12-25 12-26",
    "01-01 04-18 04-21 05-01 12-25 12-26",
    "01-01 04-03 04-06 05-01 12-25",
  ],
};
export function closed(d: string, feed: Feed) {
  return (
    new Date(d).getUTCDay() % 6 === 0 ||
    !!exceptions[feed === "fx" ? "fx" : "us"][
      Number(d.slice(0, 4)) - 2022
    ]?.includes(d.slice(5))
  );
}
export function prev(d: string, feed: Feed) {
  do {
    d = shift(d, -1);
  } while (closed(d, feed));
  return d;
}
export function due(now: Date, f: Feed) {
  const tz = zone(f),
    today = dayAt(now, tz);
  return closed(today, f) || clock(now, tz) < (f === "fx" ? "16:45" : "18:30")
    ? prev(today, f)
    : today;
}
export type Point = { day: string; value: number };
export type Market = Record<Series, Point[]>;
export function history(data: Snapshot): Market {
  const out = Object.fromEntries(
    series.map((s) => [s, [] as Point[]]),
  ) as Market;
  for (const b of data.batches) {
    if (!b.rows.length) continue;
    const f = b.key.split("-")[0] as Feed;
    for (const [day, ...values] of b.rows)
      fields[f].forEach((s, i) =>
        out[s].push({ day, value: Number(values[i]) }),
      );
  }
  for (const line of Object.values(out))
    line.sort((a, b) => a.day.localeCompare(b.day));
  return out;
}
export type Move = { from: Point; to: Point; change: number };
export function change(s: Series, from?: Point, to?: Point): Move | null {
  if (!from || !to || prev(to.day, feedOf(s)) !== from.day) return null;
  const delta =
    feedOf(s) === "fx"
      ? (to.value / from.value - 1) * 100
      : (to.value - from.value) * 100;
  return { from, to, change: Number(delta.toFixed(10)) };
}
export function reaction(s: Series, line: Point[], event: News): Move | null {
  if (!event.time) return null;
  const f = feedOf(s),
    t = new Date(event.time),
    tz = zone(f);
  const d = dayAt(t, tz),
    hour = clock(t, tz);
  const [left, right] = f === "fx" ? ["14:00", "14:25"] : ["15:20", "15:40"];
  // Be conservative around possible shortened US sessions.
  const shortened =
    f !== "fx" &&
    (/-12-(23|24|31)$|-07-0[13]$/.test(d) ||
      (/-11-2\d$/.test(d) && t.getUTCDay() === 5));
  if (!closed(d, f) && hour >= (shortened ? "11:00" : left) && hour <= right)
    return null;
  const index = line.findIndex(
    (p) => p.day > d || (p.day === d && hour < left),
  );
  return change(s, line[index - 1], line[index]);
}
export type Moves = Record<Series, Move | null>;
export function reactions(market: Market, event: News): Moves {
  return Object.fromEntries(
    series.map((s) => [s, reaction(s, market[s], event)]),
  ) as Moves;
}
export function rarity(s: Series, line: Point[], move: Move | null) {
  if (!move) return null;
  const end = line.findIndex((p) => p.day === move.from.day);
  let count = 0,
    n = 0;
  let earliest = move.from.day;
  for (let i = 0; i < 120; i++) earliest = prev(earliest, feedOf(s));
  for (let i = end; i > 0 && line[i].day > earliest; i--) {
    const earlier = change(s, line[i - 1], line[i]);
    if (!earlier) continue;
    n++;
    if (Math.abs(earlier.change) >= Math.abs(move.change)) count++;
  }
  if (n < 100) return null;
  return {
    n,
    count,
    flag:
      count / n <= 0.02 &&
      Math.abs(move.change) >= (feedOf(s) === "fx" ? 0.5 : 5),
  };
}

export const factors = [
  ...fields.nominal,
  ...fields.real,
  "EUR",
  "GBP",
  "JPY",
  "Cash",
] as const;
export type Factor = (typeof factors)[number];
export type Position = { factor: Factor; usd: number; duration: number };
export const sample: Position[] = [
  { factor: "BC_10YEAR", usd: 40000, duration: 8 },
  { factor: "BC_2YEAR", usd: 25000, duration: 1.9 },
  { factor: "EUR", usd: 20000, duration: 0 },
  { factor: "Cash", usd: 15000, duration: 0 },
];
export const bond = (key: string) =>
  key.startsWith("BC_") || key.startsWith("TC_");
export function validBook(v: unknown): v is Position[] {
  return (
    Array.isArray(v) &&
    v.length <= 30 &&
    v.every(
      (p) =>
        p &&
        factors.includes(p.factor) &&
        Number.isFinite(p.usd) &&
        p.usd > 0 &&
        p.usd <= 1e12 &&
        Number.isFinite(p.duration) &&
        p.duration >= 0 &&
        p.duration <= 50 &&
        (!bond(p.factor) || p.duration > 0),
    )
  );
}
export function impact(book: Position[], moves: Moves, scale = 1) {
  const entries = book.map((p) => {
    const k = p.factor;
    const fx = moves.USD;
    let rate: number | null = null;
    if (k === "Cash") rate = 0;
    else if (k === "EUR") rate = fx ? fx.change / 100 : null;
    else if (k === "GBP" || k === "JPY") {
      const cross = moves[k];
      if (
        fx &&
        cross &&
        fx.from.day === cross.from.day &&
        fx.to.day === cross.to.day
      )
        rate =
          fx.to.value / cross.to.value / (fx.from.value / cross.from.value) - 1;
    } else {
      const move = moves[k];
      if (move) rate = (-p.duration * move.change) / 10000;
    }
    return { ...p, delta: rate === null ? null : p.usd * rate * scale };
  });
  const total = entries.reduce((s, p) => s + p.usd, 0);
  const covered = entries.reduce(
    (s, p) => s + (p.delta === null ? 0 : p.usd),
    0,
  );
  const net =
    entries.length && entries.every((p) => p.delta !== null)
      ? entries.reduce((s, p) => s + p.delta!, 0)
      : null;
  const exposed = entries.reduce(
    (s, p) => s + (p.factor === "Cash" || p.delta === null ? 0 : p.usd),
    0,
  );
  return { entries, net, total, covered, exposed };
}
