import {
  change,
  closed,
  prev,
  rank,
  type Point,
  type Move,
  type Market,
} from "./analysis";
import { feedOf, series, shift, type News, type Series } from "./model";
import { sampleWindow } from "./time";

export type Finding = Move & { key: Series; score: ReturnType<typeof rank> };
// Include holes in the 120-interval clock but never substitute a return for one.
export function scan(key: Series, line: Point[]): Finding[] {
  const results: Finding[] = [];
  const prior: (number | null)[] = [];
  const feed = feedOf(key);
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1],
      to = line[i];
    if (from.day >= to.day)
      throw Error("Observations must be unique and sorted");
    const m = change(key, from, to);
    if (!m) {
      let cursor = to.day,
        missing = 0;
      while (cursor > from.day && missing < 120) {
        missing++;
        cursor = prev(cursor, feed);
      }
      prior.push(...Array(missing).fill(null));
      prior.splice(0, Math.max(0, prior.length - 120));
      continue;
    }
    let count = 0,
      n = 0;
    for (const size of prior)
      if (size !== null) {
        n++;
        if (size >= Math.abs(m.change)) count++;
      }
    results.push({ ...m, key, score: rank(key, m.change, count, n) });
    prior.push(Math.abs(m.change));
    if (prior.length > 120) prior.shift();
  }
  return results;
}
export function scanAll(market: Market) {
  return Object.fromEntries(
    series.map((k) => [k, scan(k, market[k])]),
  ) as Record<Series, Finding[]>;
}

export type Pair = { day: string; from: string; x: number; y: number };
function fit(rows: Pair[]) {
  const n = rows.length;
  if (n < 40) return null;
  const meanX = rows.reduce((a, r) => a + r.x, 0) / n;
  const meanY = rows.reduce((a, r) => a + r.y, 0) / n;
  let xx = 0,
    xy = 0,
    yy = 0;
  for (const r of rows) {
    const x = r.x - meanX,
      y = r.y - meanY;
    xx += x * x;
    yy += y * y;
    xy += x * y;
  }
  if (xx < 1e-14 || yy < 1e-14) return null;
  return {
    r: Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))),
    beta: xy / xx,
    intercept: meanY - (meanX * xy) / xx,
  };
}

// Each regression explains focal changes (y) in units of the peer change (x).
// Draw the sample clock from expected common dates before testing for gaps.
export function compare(
  a: Series,
  b: Series,
  lines: ReturnType<typeof scanAll>,
  end: string,
) {
  const x = new Map(lines[b].map((m) => [m.to.day, m]));
  const y = new Map(lines[a].map((m) => [m.to.day, m]));
  function match(day: string): Pair | null {
    const u = x.get(day),
      v = y.get(day);
    if (!u || !v || u.from.day !== v.from.day) return null;
    return { from: u.from.day, day, x: u.change, y: v.change };
  }
  let date = end;
  function window() {
    const rows: Pair[] = [];
    for (let i = 0; i < 60; i++) {
      do {
        date = shift(date, -1);
      } while (closed(date, feedOf(a)) || closed(date, feedOf(b)));
      const p = match(date);
      if (p) rows.push(p);
    }
    return { rows, fit: fit(rows), excluded: 60 - rows.length };
  }
  const current = match(end),
    recent = window(),
    previous = window();
  const expected =
    recent.fit && current
      ? recent.fit.intercept + recent.fit.beta * current.x
      : null;
  return {
    recent,
    previous,
    current,
    expected,
    residual: expected !== null && current ? current.y - expected : null,
  };
}
export function analogues(rows: Finding[], focus: Finding) {
  return rows
    .filter(
      (m) =>
        m.to.day < focus.to.day &&
        Math.sign(m.change) === Math.sign(focus.change),
    )
    .sort(
      (a, b) =>
        Math.abs(a.change - focus.change) - Math.abs(b.change - focus.change) ||
        b.to.day.localeCompare(a.to.day),
    )
    .slice(0, 4);
}
export function relationship(a: Series, b: Series) {
  const f = feedOf(a),
    g = feedOf(b);
  if(f===g&&f==="india")return "INR growth NAVs track different Indian equity baskets. Sector and broad-market holdings can overlap. Fees and tracking differences affect the funds."
  if(f===g&&f==="crypto")return "BTC and ETH reference prices share a USD quote and a midnight UTC fix. Trading continues through weekends."
  if(f!==g&&[f,g].some(x=>x==="india"||x==="crypto"))return "Different trading calendars and valuation times. Only matching start and end dates enter the sample. The returns can still span different hours and currencies."
  if (f === "fx" && g === "fx")
    return "Both quotes have the euro as their base. A move in the euro can affect both.";
  if (f === "fx" || g === "fx")
    return "The ECB and Treasury sample at different times. Matching dates still leave asynchronous observations.";
  if (f === g)
    return "Both tenors come from the same fitted Treasury curve. They share underlying inputs.";
  if (a.slice(3) === b.slice(3))
    return "Same tenor across nominal and real curves. Their spread is an inflation-compensation proxy that can also reflect risk premia.";
  return "These yields differ in maturity and inflation treatment. Both differences can matter.";
}
export function evidence(move: Finding, events: News[], selected?: string) {
  const f = feedOf(move.key);
  const start = sampleWindow(move.from.day, f),
    end = sampleWindow(move.to.day, f);
  const left = shift(move.from.day, -1),
    right = shift(move.to.day, 1);
  const entries = events
    .filter((e) => e.id === selected || (e.date >= left && e.date <= right))
    .map((event) => {
      const t = event.time ? new Date(event.time).toISOString() : null;
      const timing = !t
        ? "Time unknown"
        : t < start.from
          ? "Before interval"
          : t > end.to
            ? "After interval"
            : t > start.to && t < end.from
              ? "Inside interval"
              : "Timing uncertain";
      return { event, timing };
    })
    .sort((a, b) =>
      (a.event.time || a.event.date).localeCompare(
        b.event.time || b.event.date,
      ),
    );
  return { start, end, entries };
}
