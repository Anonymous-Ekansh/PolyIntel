"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  ExternalLink,
} from "lucide-react";
import {
  attribution,
  dayAt,
  feedOf,
  fields,
  names,
  series,
  shift,
  type Feed,
  type News,
  type Series,
} from "../src/model";
import { change, closed, prev } from "../src/analysis";
import { analogues, compare, evidence, scanAll } from "../src/forensics";
import type { Projection } from "../src/replay";
import Chart from "./Chart";
import { Comparison, Similar, Timeline, source } from "./Investigation";
import { Navigation } from "./Navigation";
import Modal from "./Modal";
import { date, delta, level, tone } from "./format";

export type WorkspaceData = {
  view: Projection;
  health: { checked: string; stale: boolean; offline: boolean } | null;
  missing: Series[];
};
type ModalName = "data" | "rows" | "method";

const feedNames: Record<Feed, string> = {
  india: "Indian equity funds",
  crypto: "Crypto",
  nominal: "US nominal yields",
  real: "US real yields",
  fx: "Euro reference rates",
};
const families = ["All", "India", "Crypto", "US rates", "FX"] as const;
type Family = (typeof families)[number];
const familyOf = (f: Feed): Family =>
  f === "india"
    ? "India"
    : f === "crypto"
      ? "Crypto"
      : f === "fx"
        ? "FX"
        : "US rates";
const ordered: Series[] = [
  ...fields.india,
  ...fields.crypto,
  ...fields.nominal,
  ...fields.real,
  ...fields.fx,
];

function peerFor(s: Series): Series {
  if (s === "NIFTY50") return "NEXT50";
  if (s === "NEXT50" || s === "BANK") return "NIFTY50";
  if (s === "BTC") return "ETH";
  if (s === "ETH") return "BTC";
  if (s === "USD") return "GBP";
  if (s === "GBP" || s === "JPY") return "USD";
  if (feedOf(s) === "nominal") return s === "BC_10YEAR" ? "TC_10YEAR" : "BC_10YEAR";
  return s === "TC_10YEAR" ? "BC_10YEAR" : "BC_5YEAR";
}
function providerName(key: string) {
  if (key === "india") return "Indian equity funds · MFapi";
  if (key === "crypto") return "Coin Metrics Community · CC BY-NC 4.0";
  if (key === "editorial") return "Reviewed event catalog";
  if (key === "fed" || key === "press") return "Federal Reserve releases";
  if (key.startsWith("nominal")) return "US Treasury nominal curve";
  if (key.startsWith("real")) return "US Treasury real curve";
  if (key.startsWith("fx")) return "ECB reference rates";
  return key;
}
function toUrl(params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const text = query.toString();
  return "/investigate" + (text ? "?" + text : "");
}

export default function Workspace({
  data,
  initial,
  eventId,
  initialPeer,
}: {
  data: WorkspaceData;
  initial: Series;
  eventId?: string;
  initialPeer?: Series;
}) {
  const { view, health, missing } = data;
  const router = useRouter();
  const strict = !!view.capture;
  const [s, setS] = useState<Series>(initial);
  const [b, setB] = useState<Series>(initialPeer ?? peerFor(initial));
  const [day, setDay] = useState(view.day);
  const [hour, setHour] = useState(view.hour);
  const [today, setToday] = useState(view.day);
  const [family, setFamily] = useState<Family>("All");
  const [modal, setModal] = useState<ModalName | null>(null);

  useEffect(() => setS(initial), [initial]);
  useEffect(() => setB(initialPeer ?? peerFor(initial)), [initial, initialPeer]);
  useEffect(() => {
    setDay(view.day);
    setHour(view.hour);
  }, [view.day, view.hour]);
  useEffect(() => setToday(dayAt(new Date(), "America/New_York")), []);

  const lines = useMemo(() => scanAll(view.market), [view.market]);
  const feed = feedOf(s);
  const findings = lines[s];
  const limit = view.limits[feed];
  const focal = useMemo(
    () => findings.filter((m) => m.to.day <= limit).at(-1) ?? null,
    [findings, limit],
  );
  const chartDay = focal?.to.day ?? limit;
  const selected = view.events.find((e) => e.id === eventId);
  const trail = useMemo(
    () => (focal ? evidence(focal, view.events, selected?.id) : null),
    [focal, view.events, selected?.id],
  );
  const flags = useMemo(
    () => new Set(findings.filter((m) => m.score?.flag).map((m) => m.to.day)),
    [findings],
  );
  const peer = b === s ? peerFor(s) : b;
  const result = focal ? compare(s, peer, lines, focal.to.day) : null;
  const prior = focal ? analogues(findings, focal) : [];
  const flagged = useMemo(() => {
    const start = shift(view.day, -120);
    return series
      .flatMap((k) => lines[k])
      .filter(
        (m) =>
          m.score?.flag &&
          m.to.day >= start &&
          m.to.day <= view.limits[feedOf(m.key)],
      )
      .sort(
        (a, z) =>
          z.to.day.localeCompare(a.to.day) ||
          Math.abs(z.change) - Math.abs(a.change),
      );
  }, [lines, view.day, view.limits]);
  const visible = flagged.filter(
    (m) => family === "All" || familyOf(feedOf(m.key)) === family,
  );
  const warn = !!health && (health.stale || health.offline || missing.length > 0);

  function navigate(next: {
    day?: string;
    time?: string;
    symbol?: Series;
    peer?: Series;
    event?: string | null;
    mode?: "captured" | null;
  }) {
    const captured =
      next.mode === undefined ? strict : next.mode === "captured";
    const event = next.event === undefined ? eventId : next.event;
    router.push(
      toUrl({
        day: next.day ?? view.day,
        time: next.time ?? view.hour,
        mode: captured ? "captured" : undefined,
        symbol: next.symbol ?? s,
        peer: next.peer ?? peer,
        event: event ?? undefined,
      }),
      { scroll: false },
    );
  }
  function nextPeerFor(k: Series) {
    if (k === s) return peer;
    if (k === peer) return s === k ? peerFor(k) : s;
    return feedOf(k) === feedOf(peer) ? peer : peerFor(k);
  }
  function selectSeries(k: Series) {
    if (k === s) return;
    const nextPeer = nextPeerFor(k);
    setS(k);
    navigate({ symbol: k, peer: nextPeer });
  }
  function openSession(k: Series, d: string) {
    const nextPeer = nextPeerFor(k);
    setS(k);
    navigate({ day: d, time: "23:59", symbol: k, peer: nextPeer, event: null });
  }
  // Links keep the cursor when selecting an event already on the timeline.
  function sessionUrl(k: Series, d: string, event?: News) {
    if (event)
      return toUrl({
        day: view.day,
        time: view.hour,
        mode: strict ? "captured" : undefined,
        symbol: k,
        peer: nextPeerFor(k),
        event: event.id,
      });
    return toUrl({
      day: d,
      time: "23:59",
      mode: strict ? "captured" : undefined,
      symbol: k,
      peer: nextPeerFor(k),
    });
  }
  function choosePeer(k: Series) {
    if (k === s) return;
    setB(k);
    navigate({ peer: k });
  }
  function step(direction: -1 | 1) {
    if (!focal) return;
    let d = chartDay;
    if (direction < 0) {
      d = prev(d, feed);
      if (d < "2022-01-03") return;
    } else {
      do {
        d = shift(d, 1);
      } while (closed(d, feed));
      if (d > today) return;
    }
    setDay(d);
    navigate({ day: d, time: "23:59", event: null });
  }
  function apply(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < "2022-01-03" || day > today)
      return;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hour)) return;
    navigate({ day, time: hour, event: null });
  }

  const at = chartDay;
  const rows = view.market[s]
    .filter((p) => p.day <= at)
    .slice(-120)
    .reverse();
  const latestHref = toUrl({
    mode: strict ? "captured" : undefined,
    symbol: s,
    peer,
    event: selected?.id,
  });
  const modeUrl = (captured: boolean) =>
    toUrl({
      day: view.day,
      time: view.hour,
      mode: captured ? "captured" : undefined,
      symbol: s,
      peer,
      event: selected?.id,
    });

  return (
    <>
      <Navigation>
        <button onClick={() => setModal("data")}>
          <i className={warn ? "stale" : ""} />
          {warn ? "Check data" : "Data sources"}
        </button>
        <button
          className="icon"
          aria-label="Method and limits"
          onClick={() => setModal("method")}
        >
          <CircleHelp size={18} />
        </button>
      </Navigation>
      <main className="wrap" id="main">
        {warn && (
          <button className="alert" onClick={() => setModal("data")}>
            {health?.offline
              ? "Bundled archive · Local database unavailable"
              : health?.stale
                ? "Delayed or stale feeds · Showing last saved data"
                : "Some instruments are behind the cursor"}
            {" · Check sources "}
            <ChevronRight size={15} />
          </button>
        )}
        <div className="intro row wsIntro">
          <div>
            <div className="meta">
              <span className="chip">Investigation</span>
              <span>{date(view.day, true, true)}</span>
              <i />
              <span>{view.hour} ET cursor</span>
              <i />
              <span>{strict ? "Captured history" : "Historical reconstruction"}</span>
            </div>
            <h1>
              {names[s]}
              {focal ? " · " + date(focal.to.day, true) : ""}
            </h1>
            <p>
              {focal
                ? `Moved from ${level(s, focal.from.value)} to ${level(s, focal.to.value)} (${delta(s, focal.change)}) over the session ending ${date(focal.to.day, true)}. ${
                    focal.score
                      ? focal.score.flag
                        ? `Unusual: ${focal.score.count} of ${focal.score.n} prior moves were as large.`
                        : `${focal.score.count} of ${focal.score.n} prior moves were as large.`
                      : "Fewer than 100 prior moves are available, so this change is not ranked."
                  }`
                : "No complete session change is available for this instrument at this cursor. Move the cursor later or choose another instrument."}
            </p>
          </div>
          <div className="actions">
            <button onClick={() => setModal("rows")}>
              <ExternalLink size={15} /> Observations
            </button>
          </div>
        </div>

        <section className="panel wsControls" aria-label="Replay controls">
          <form onSubmit={apply}>
            <label className="field">
              Cursor date (New York)
              <input
                type="date"
                min="2022-01-03"
                max={today}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            <label className="field">
              Time (ET)
              <input
                type="time"
                value={hour}
                onChange={(e) => setHour(e.target.value)}
              />
            </label>
            <button className="primary" type="submit">
              Set cursor
            </button>
          </form>
          <div className="wsStep">
            <button
              onClick={() => step(-1)}
              disabled={chartDay <= "2022-01-03"}
            >
              <ArrowLeft size={15} /> Earlier session
            </button>
            <button onClick={() => step(1)} disabled={chartDay >= today}>
              Later session <ChevronRight size={15} />
            </button>
            <a href={latestHref}>Latest</a>
            <span className="wsMode" role="group" aria-label="Replay mode">
              <a href={modeUrl(false)} aria-current={!strict ? "page" : undefined}>
                Reconstruction
              </a>
              <a href={modeUrl(true)} aria-current={strict ? "page" : undefined}>
                Captured
              </a>
            </span>
          </div>
        </section>
        <p className="wsNote">
          {strict
            ? "Captured history uses only a publication PolyIntel saved at or before the cursor."
            : "Historical reconstruction cuts observations and releases at the cursor from the current archive, which can include later revisions."}{" "}
          Cursor steps affect every chart, comparison and citation on this page.
        </p>

        {selected && (
          <div className="wsEvent">
            <span>
              <b>Selected event</b> · {selected.title} · {selected.publisher}
            </span>
            <span className="actions">
              <a href={selected.url} target="_blank" rel="noreferrer">
                Original release <ArrowUpRight size={13} />
              </a>
              <button className="link" onClick={() => navigate({ event: null })}>
                Clear
              </button>
            </span>
          </div>
        )}

        <div className="wsGrid">
          <div className="wsMain">
            <Chart
              s={s}
              line={view.market[s]}
              move={focal}
              event={selected}
              day={chartDay}
              pick={selectSeries}
              inspect={() => setModal("rows")}
              flags={flags}
              jump={(d) => openSession(s, d)}
            />

            {focal && result && (
              <section className="panel">
                <Comparison
                  s={s}
                  b={peer}
                  choose={choosePeer}
                  result={result}
                  jump={sessionUrl}
                />
              </section>
            )}

            <section className="panel tablePanel wsCross">
              <div className="row">
                <h2>Cross-asset moves at cursor</h2>
                <small>Latest completed session for each instrument</small>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Instrument</th>
                      <th>Session</th>
                      <th>Level</th>
                      <th>Change</th>
                      <th>Prior moves</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordered.map((k) => {
                      const m = lines[k].at(-1) ?? null;
                      return (
                        <tr
                          key={k}
                          onClick={() => openSession(k, m?.to.day ?? view.day)}
                          className={s === k ? "selected" : ""}
                        >
                          <td>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openSession(k, m?.to.day ?? view.day);
                              }}
                            >
                              {names[k]}
                            </button>
                            <small>{feedNames[feedOf(k)]}</small>
                          </td>
                          <td>{m ? date(m.to.day, true) : "—"}</td>
                          <td>{m ? level(k, m.to.value) : "—"}</td>
                          <td className={tone(m?.change ?? 0)}>
                            {m ? delta(k, m.change) : "—"}
                          </td>
                          <td>
                            {m?.score ? `${m.score.count} of ${m.score.n}` : "—"}
                          </td>
                          <td>
                            {m?.score?.flag ? (
                              <span className="chip hitChip">Unusual</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="tableNote">
                India: MFapi direct-growth fund NAVs. Crypto: Coin Metrics
                Community PriceUSD (CC BY-NC 4.0). US rates: Treasury par yield
                curves. FX: ECB euro reference rates. Changes calculated by
                PolyIntel. Select a row to investigate it at this cursor.
              </div>
            </section>
          </div>

          <aside className="wsSide">
            {focal && trail ? (
              <section className="panel">
                <div className="row">
                  <h2>Event timeline</h2>
                  <small>Nearby releases · ±1 day</small>
                </div>
                <Timeline move={focal} trail={trail} view={view} jump={sessionUrl} />
              </section>
            ) : (
              <section className="panel">
                <h2>Event timeline</h2>
                <p>
                  Choose an instrument with a completed session change to place
                  nearby releases on the timeline.
                </p>
              </section>
            )}

            {focal && (
              <section className="panel">
                <div className="row">
                  <h2>Historical analogues</h2>
                  <small>{names[s]}</small>
                </div>
                <Similar move={focal} prior={prior} jump={sessionUrl} view={view} />
              </section>
            )}

            <section className="panel">
              <div className="row">
                <h2>Unusual moves</h2>
                <small>Last 120 days to cursor</small>
              </div>
              <div className="segments flagFilters" role="group" aria-label="Market filter">
                {families.map((name) => (
                  <button
                    key={name}
                    aria-pressed={family === name}
                    onClick={() => setFamily(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="flagList">
                {visible.map((m) => (
                  <button
                    key={m.key + m.to.day}
                    className="flagRow"
                    onClick={() => openSession(m.key, m.to.day)}
                  >
                    <span>
                      {date(m.to.day, true)}
                      <small>{names[m.key]}</small>
                    </span>
                    <span className="flagValue">
                      <b className={tone(m.change)}>{delta(m.key, m.change)}</b>
                      <small>
                        {m.score?.count} of {m.score?.n} prior moves as large
                      </small>
                    </span>
                  </button>
                ))}
                {!visible.length && (
                  <div className="empty">
                    No unusual moves in this filter and window.
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>

        <footer>
          <span>
            PolyIntel · {strict ? "Captured history" : "Historical reconstruction"} ·{" "}
            {date(view.day, true)}
          </span>
          <button onClick={() => setModal("data")}>
            Data & limits · revision {view.revision.slice(0, 8)}{" "}
            <ExternalLink size={13} />
          </button>
        </footer>
      </main>

      {modal && (
        <Modal
          title={
            modal === "data"
              ? "Data sources and limits"
              : modal === "rows"
                ? "Daily observations"
                : "Method and limits"
          }
          close={() => setModal(null)}
        >
          {modal === "rows" ? (
            <div className="prose">
              <h3>
                {names[s]} · {s}
              </h3>
              <p>
                {attribution(s)} · Through {date(at, true)}.{" "}
                {source(view, s, at) && (
                  <a href={source(view, s, at)} target="_blank" rel="noreferrer">
                    Source file <ExternalLink size={13} />
                  </a>
                )}
              </p>
              <p>
                Move counts compare absolute daily changes, including ties, over
                the preceding 120 expected intervals. At least 100 valid changes
                are required.
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Level</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const m = change(s, rows[i + 1], r)?.change ?? null;
                      const link = source(view, s, r.day);
                      return (
                        <tr key={r.day}>
                          <td>
                            {link ? (
                              <a href={link} target="_blank" rel="noreferrer">
                                {date(r.day, true)}
                              </a>
                            ) : (
                              date(r.day, true)
                            )}
                          </td>
                          <td>{level(s, r.value)}</td>
                          <td className={tone(m ?? 0)}>
                            {m === null ? "—" : delta(s, m)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : modal === "data" ? (
            <div className="prose wsScroll">
              <p>
                {strict ? "Captured history" : "Historical reconstruction"} ·{" "}
                {new Date(view.cursor).toISOString()} · Revision{" "}
                {view.revision.slice(0, 12)}
                {health && (
                  <>
                    <br />
                    Last check {new Date(health.checked).toUTCString()} ·{" "}
                    {health.stale ? "Stale" : "Checked within 36h"}
                    {health.offline ? " · Bundled archive" : ""}
                  </>
                )}
              </p>
              <h3>Coverage at cursor</h3>
              <table>
                <thead>
                  <tr>
                    <th>Market</th>
                    <th>Latest row</th>
                    <th>Cutoff</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(fields) as Feed[]).map((f) => {
                    const last = view.market[fields[f][0]].at(-1)?.day;
                    const cutoff = view.limits[f];
                    return (
                      <tr key={f}>
                        <td>{feedNames[f]}</td>
                        <td>{last ? date(last, true) : "—"}</td>
                        <td>{cutoff}</td>
                        <td>{last === cutoff ? "At cutoff" : "Pending"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <h3>Sources</h3>
              {Object.entries(view.sources)
                .sort(([a], [z]) => a.localeCompare(z))
                .map(([key, url]) => (
                  <div className="sourceRow" key={key}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {providerName(key)} <ExternalLink size={14} />
                    </a>
                    <small>{key}</small>
                  </div>
                ))}
              <h3>Replay limits</h3>
              <p>
                Observations are daily references, not intraday quotes. Sampling
                times are estimates in each market&apos;s local clock: US yields
                around 15:20–15:40 ET, ECB references around 14:00–14:25
                Frankfurt, Indian fund NAVs at 15:00–16:00 IST and held until
                06:00 IST the next day, and crypto rows at the 00:00 UTC
                observation on their date, held until 00:00 UTC the next day.
                The cursor hides later rows and releases, but a reconstruction
                can include revisions that were not public then.
              </p>
              {missing.length > 0 && (
                <p>
                  Behind the cutoff: {missing.map((k) => names[k]).join(", ")}.
                </p>
              )}
              <p>
                The event catalog is a reviewed selection of official releases.
                A missing match reports catalog coverage only. Daily data cannot
                isolate the effect of one release, and none of these measures
                establish causation.
              </p>
            </div>
          ) : (
            <div className="prose wsScroll">
              <h3>Unusual changes</h3>
              <p>
                Each change is ranked by absolute size against the preceding 120
                expected intervals of its own series. At least 100 valid changes
                are required and ties count against detection. A series is
                flagged when at most 2% of those moves were as large and the
                change clears 5 bp for yields, 0.50% for FX, 1% for Indian fund
                NAVs or 3% for crypto.
              </p>
              <h3>Event timing</h3>
              <p>
                A release is inside an interval only when its documented time
                sits between the two sampling windows. Date-only entries and
                overlapping windows stay uncertain. The timeline shows releases
                one calendar day either side, up to the cursor.
              </p>
              <h3>Comparisons</h3>
              <p>
                Pairs use changes with identical start and end session dates,
                excluding the focal day, over two non-overlapping windows of 60
                common dates. The residual is descriptive. Shared calendars,
                asynchronous samples and a common factor such as the euro or USD
                quote can drive co-movement.
              </p>
              <h3>Historical analogues</h3>
              <p>
                Earlier same-sign changes closest in size, shown with their
                release counts. Similar size alone says nothing about the cause.
              </p>
              <h3>Replay modes</h3>
              <p>
                Reconstruction cuts the current archive at the cursor and can
                include later revisions. Captured history uses only a publication
                PolyIntel saved at or before the cursor, so it covers only the
                period since the first local sync.
              </p>
              <p>
                PolyIntel calculates all changes, ranks and regressions. Original
                sources retain their own terms. Review the provider terms before
                redistributing data.
              </p>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
