import { XMLParser, XMLValidator } from "fast-xml-parser";
import { parse } from "csv-parse/sync";
import { createHash } from "node:crypto";
import {
  fields,
  dayAt,
  iso,
  zone,
  type Feed,
  type News,
  type Row,
  type Batch,
} from "../src/model";
import { z } from "zod";
import { instant } from "../src/time";

const date = z.iso.date();
const release = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  date,
  time: z.iso.datetime().nullable(),
  title: z.string().min(1),
  summary: z.string(),
  publisher: z.string().min(1),
  type: z.enum([
    "Inflation",
    "Central banks",
    "Fiscal policy",
    "Geopolitics",
    "India","Crypto",
    "Banking",
    "Policy news",
  ]),
  url: z.url({
    protocol: /^https$/,
    hostname:
      /^(www\.)?(bls\.gov|federalreserve\.gov|gov\.uk|boj\.or\.jp|ecb\.europa\.eu|consilium\.europa\.eu|pib\.gov\.in|sec\.gov|blockchain\.com|ethereum\.org|blog\.ethereum\.org)$/,
  }),
});
export function catalog(input: unknown, now: Date): News[] {
  const events = z.array(release).min(1).parse(input);
  for (const key of ["url", "id"] as const)
    if (new Set(events.map((e) => e[key])).size !== events.length)
      throw Error("Duplicate event " + key);
  if (
    events.some(
      (e) =>
        e.date > iso(now) ||
        (e.time &&
          (Date.parse(e.time) > +now ||
            dayAt(new Date(e.time), zone("nominal")) !== e.date)),
    )
  )
    throw Error("Invalid event time");
  return events;
}
export const hash = (str: string) =>
  createHash("sha256").update(str).digest("hex");
function xml(body: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(body) || XMLValidator.validate(body) !== true)
    throw Error("Invalid XML");
  return new XMLParser({
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: false,
  }).parse(body);
}
export function fed(body: string, now: Date): News[] {
  const items = xml(body)?.rss?.channel?.item;
  if (!items) throw Error("Missing RSS items");
  const unique = new Map<string, News>();
  for (const item of [items].flat()) {
    const url = String(item.link);
    const match =
      /^https:\/\/www\.federalreserve\.gov\/newsevents\/pressreleases\/(monetary\d{8}[a-z])\.htm$/.exec(
        url,
      );
    if (!match || !item.title || !/GMT$/.test(item.pubDate))
      throw Error("Unexpected Fed entry");
    const date = new Date(item.pubDate);
    const title = String(item.title)
      .replace(/&#39;|&apos;/g, "'")
      .replaceAll("&amp;", "&")
      .trim();
    const statement = title === "Federal Reserve issues FOMC statement";
    const event: News = {
      id: match[1],
      title,
      url,
      time: date.toISOString(),
      date: dayAt(date, zone("nominal")),
      publisher: "Federal Reserve",
      type: statement ? "Central banks" : "Policy news",
      summary: statement
        ? "The Federal Open Market Committee published its monetary policy decision."
        : "Federal Reserve monetary policy release. Open the original for full context.",
    };
    const old = unique.get(url);
    if (old && JSON.stringify(old) !== JSON.stringify(event))
      throw Error("Conflicting RSS entries");
    unique.set(url, event);
  }
  return catalog(Array.from(unique.values()), now);
}

export function market(
  feed: Feed,
  year: number,
  body: string,
  now: Date,
): Row[] {
  const expected = fields[feed] as readonly string[];
  const rows = new Map<string, Map<string, string>>();
  const today = dayAt(now, zone(feed));
  function add(d: string, field: string, v: string) {
    if (
      !date.safeParse(d).success ||
      !d.startsWith(String(year)) ||
      d > today ||
      [0, 6].includes(new Date(d).getUTCDay())
    )
      throw Error("Unexpected observation date " + d);
    if (
      !expected.includes(field) ||
      !/^-?\d+(\.\d+)?$/.test(v) ||
      !Number.isFinite(+v) ||
      (feed === "fx" && +v <= 0)
    )
      throw Error("Invalid " + field + " on " + d);
    const values = rows.get(d) ?? new Map<string, string>();
    if (values.has(field) && values.get(field) !== v)
      throw Error("Conflicting duplicate on " + d);
    values.set(field, v);
    rows.set(d, values);
  }
  if (feed === "fx") {
    for (const r of parse<Record<string, string>>(body, {
      columns: true,
      bom: true,
      skip_empty_lines: true,
    })) {
      if (
        r.KEY !== `EXR.D.${r.CURRENCY}.EUR.SP00.A` ||
        r.CURRENCY_DENOM !== "EUR" ||
        r.OBS_STATUS !== "A"
      )
        throw Error("Unexpected FX quote or status");
      add(r.TIME_PERIOD, r.CURRENCY, r.OBS_VALUE);
    }
  } else {
    const entries = xml(body)?.feed?.entry;
    if (!entries) throw Error("No Treasury entries");
    for (const entry of [entries].flat()) {
      const r = entry.content.properties;
      if (!/^\d{4}-\d\d-\d\dT00:00:00$/.test(r.NEW_DATE))
        throw Error("Invalid session");
      for (const name of expected) add(r.NEW_DATE.slice(0, 10), name, r[name]);
    }
  }
  if (!rows.size || (year < Number(today.slice(0, 4)) && rows.size < 230))
    throw Error("Incomplete year");
  return [...rows.keys()].sort().map((d) => [
    d,
    ...expected.map((f) => {
      const value = rows.get(d)!.get(f);
      if (!value) throw Error("Incomplete row on " + d);
      return value;
    }),
  ]);
}

export const newsURL =
  "https://www.federalreserve.gov/feeds/press_monetary.xml";
export const pressURL = "https://www.federalreserve.gov/json/ne-press.json";
export function press(body: string, now: Date) {
  const rows = z
    .array(
      z
        .object({ d: z.string(), t: z.string(), l: z.string(), pt: z.string() })
        .or(z.object({ updateDate: z.string() })),
    )
    .parse(JSON.parse(body.trim()));
  const releases: News[] = [];
  for (const row of rows) {
    if (
      !("d" in row) ||
      !["Monetary Policy", "Banking and Consumer Regulatory Policy"].includes(
        row.pt,
      )
    )
      continue;
    if (Number(row.d.split(" ")[0].split("/")[2]) < 2022) continue;
    const m =
      /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d\d):00 (AM|PM)$/.exec(row.d);
    if (!m) throw Error("Unrecognized press index clock");
    const date = [m[3], m[1].padStart(2, "0"), m[2].padStart(2, "0")].join("-");
    const path = /^\/newsevents\/pressreleases\/([a-z]+\d{8}[a-z])\.htm$/.exec(
      row.l,
    );
    if (!path || !path[1].includes(date.replaceAll("-", "")))
      throw Error("Release path/date mismatch");
    const hour = (Number(m[4]) % 12) + (m[6] === "PM" ? 12 : 0);
    const time = instant(date, String(hour).padStart(2, "0") + ":" + m[5]);
    const title = row.t
      .replace(/&#39;|&apos;/g, "'")
      .replaceAll("&amp;", "&")
      .replaceAll("&quot;", '"')
      .trim();
    releases.push({
      id: path[1],
      date,
      time,
      title,
      url: "https://www.federalreserve.gov" + row.l,
      publisher: "Federal Reserve",
      type:
        row.pt === "Monetary Policy"
          ? title === "Federal Reserve issues FOMC statement"
            ? "Central banks"
            : "Policy news"
          : "Banking",
      summary:
        row.pt +
        " release from the Federal Reserve. See the official record for details.",
    });
  }
  return catalog(releases, now);
}
export function endpoint(feed: Feed, year: number) {
  if (feed === "fx")
    return `https://data-api.ecb.europa.eu/service/data/EXR/D.USD+JPY+GBP.EUR.SP00.A?startPeriod=${year}-01-01&endPeriod=${year}-12-31&format=csvdata`;
  return `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_${feed === "real" ? "real_" : ""}yield_curve&field_tdr_date_value=${year}`;
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export async function download(
  url: string,
  request = fetch,
  sleep = wait,
  maxBytes = 4000000,
) {
  for (let n = 0; ; n++) {
    let pause = 1000 * 2 ** n + Math.random() * 400;
    let failure = "Network timeout or connection failure";
    let retry = true;
    try {
      const res = await request(url, {
        redirect: "error",
        signal: AbortSignal.timeout(90000),
      });
      if (res.ok && res.body) {
        const chunks: Uint8Array[] = [];
        let len = 0;
        for await (const chunk of res.body) {
          if ((len += chunk.length) > maxBytes) {
            retry = false;
            throw Error("Payload too large");
          }
          chunks.push(chunk);
        }
        return Buffer.concat(chunks).toString("utf8");
      }
      await res.body?.cancel();
      failure = "HTTP " + res.status;
      retry = res.status === 429 || res.status >= 500 || res.status === 408;
      const after = res.headers.get("retry-after");
      if (after)
        pause = Math.max(
          pause,
          isNaN(+after) ? Date.parse(after) - Date.now() : +after * 1000,
        );
    } catch (error) {
      if (!retry) throw error;
    }
    if (!retry || n === 2 || !Number.isFinite(pause) || pause > 30000)
      throw Error(failure);
    await sleep(pause);
  }
}

export async function fetchBatch(key: string, prior?: Batch): Promise<Batch> {
  const [feed, year] = key.split("-") as [Feed, string];
  const url =
    key === "fed"
      ? newsURL
      : key === "press"
        ? pressURL
        : endpoint(feed, +year);
  const body = await download(url);
  const now = new Date();
  if (key === "press") {
    const events = press(body, now);
    const current = new Set(events.map((e) => e.url));
    if (events.length < 300 || prior?.events.some((e) => !current.has(e.url)))
      throw Error("Incomplete Fed press archive");
    return {
      key,
      url,
      seen: now.toISOString(),
      hash: hash(body),
      rows: [],
      events,
    };
  }
  const rows = key === "fed" ? [] : market(feed, +year, body, now);
  const dates = new Set(rows.map((r) => r[0]));
  if (prior?.rows.some((r) => !dates.has(r[0])))
    throw Error("Previously published observation missing");
  let events: News[] = [];
  if (key === "fed") {
    const merged = new Map(prior?.events.map((e) => [e.url, e]));
    for (const event of fed(body, now)) merged.set(event.url, event);
    events = catalog(
      [...merged.values()].sort((a, b) => b.date.localeCompare(a.date)),
      now,
    );
  }
  return { key, url, seen: now.toISOString(), hash: hash(body), rows, events };
}
