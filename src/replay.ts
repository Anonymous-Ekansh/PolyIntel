import { due, history, type Market } from "./analysis";
import { clock, dayAt, feedOf, series, zone,fields, type Feed } from "./model";
import { instant } from "./time";
import { readDesk, type DeskData } from "./read";
import { hash } from "../jobs/sources";
import { z } from "zod";

const eastern = zone("nominal");
export function cursor(day?: string, hour?: string, now = new Date()) {
  if (!day) return now;
  if (
    !z.iso.date().safeParse(day) ||
    day < "2022-01-03" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(hour ?? "19:00")
  )
    throw Error("Invalid replay time");
  const cutoff = new Date(instant(day, hour ?? "19:00", eastern));
  return +cutoff > +now ? now : cutoff;
}

// This is the only boundary through which the replay client can see provider data.
// Do not serialize DeskData, raw batches, check errors, counts, or unrestricted links.
export function project(data: DeskData, at: Date, strict: boolean) {
  const { snapshot } = data;
  if (strict && Date.parse(snapshot.checked) > +at)
    throw Error("Capture after cursor");
  const until = dayAt(at, eastern);
  const limits = Object.fromEntries(
    (Object.keys(fields) as Feed[]).map((f) => [f, due(at, f)]),
  ) as Record<Feed, string>;
  const raw = history(snapshot);
  const market = Object.fromEntries(
    series.map((k) => [k, raw[k].filter((p) => p.day <= limits[feedOf(k)])]),
  ) as Market;
  const events = data.events.filter((e) =>
    e.time ? Date.parse(e.time) <= +at : e.date < until,
  );
  const sources: Record<string, string> = {};
  for (const batch of snapshot.batches) {
    const f = batch.key.split("-")[0] as Feed;
    if (batch.rows.length && batch.rows[0][0] <= limits[f])
      sources[batch.key] = batch.url;
  }
  const revision = hash(JSON.stringify([market, events, sources]));
  return {
    market,
    events,
    sources,
    limits,
    revision,
    capture: strict ? snapshot.checked : null,
    cursor: at.toISOString(),
    day: until,
    hour: clock(at, eastern),
  };
}
export type Projection = ReturnType<typeof project>;
export function replay(at: Date, strict: boolean, latest: boolean) {
  const data = readDesk(strict ? at.toISOString() : undefined);
  if (!data) return null;
  const view = project(data, at, strict);
  const missing = series.filter(
    (k) => (view.market[k].at(-1)?.day ?? "") < view.limits[feedOf(k)],
  );
  const health = latest
    ? {
        checked: data.snapshot.checked,
        stale:
          !!missing.length ||
          data.error ||
          Object.keys(data.snapshot.errors).length > 0 ||
          +at - Date.parse(data.snapshot.checked) > 36 * 3600000,
        offline: data.offline,
      }
    : null;
  return { view, health, missing };
}
