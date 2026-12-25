"use client";
import { useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Database,
  ExternalLink,
  FileText,
  Landmark,
  Layers3,
  PenLine,
  Search,
  X,
} from "lucide-react";
import {
  feedOf,
  fields,
  names,
  series,
  shift,
  type Feed,
  type News,
  type Series,
} from "../src/model";
import { initialEvent } from "../src/catalog";
import { relevance } from "../src/relevance";
import type { DeskData } from "../src/read";
import {
  change,
  due,
  history as buildMarket,
  impact,
  rarity,
  reactions,
  sample,
  validBook,
  type Market,
  type Moves,
  type Position,
} from "../src/analysis";
import Chart, { Spark } from "./Chart";
import { Editor, Method, Scenario } from "./Portfolio";
import { date, delta, et, level, money, tone, label } from "./format";

const tabs = ["Briefing", "Events", "Markets", "Portfolio"] as const;
type Tab = (typeof tabs)[number];
const icons = [BookOpen, CalendarDays, ChartNoAxesCombined, BriefcaseBusiness];
const storage = "polyintel.holdings.v1";
const providers = {
  nominal: "US Treasury",
  real: "US Treasury · Real",
  fx: "European Central Bank",
};
const dialogs = {
  edit: "Edit portfolio",
  method: "Scenario assumptions",
  data: "Data sources",
  rows: "Daily observations",
  help: "About this desk",
  export: "Export briefing",
};
type Dialog = keyof typeof dialogs;
const sorted: Series[] = [
  "BC_10YEAR",
  "BC_2YEAR",
  "BC_5YEAR",
  "BC_30YEAR",
  "TC_10YEAR",
  "TC_5YEAR",
  "USD",
  "GBP",
  "JPY",
];

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inner">
        <div className="row modalHead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function EventList({
  events,
  open,
  book,
  example,
  market,
}: {
  events: News[];
  open: (e: News) => void;
  book: Position[];
  example: boolean;
  market: Market;
}) {
  const [linkedOnly, filterLinked] = useState(false);
  const estimates = useMemo(
    () =>
      new Map(
        events.map((e) => [
          e.id,
          {
            ...relevance(e, book),
            estimate: impact(book, reactions(market, e)).net,
          },
        ]),
      ),
    [events, market, book],
  );
  const [q, query] = useState(""),
    [type, setType] = useState("All categories");
  const results = events.filter(
    (e) =>
      (type === "All categories" || e.type === type) &&
      (!linkedOnly || estimates.get(e.id)!.linkedUSD > 0) &&
      [
        e.title,
        e.summary,
        e.date,
        e.type,
        e.publisher,
        e.url,
        estimates.get(e.id)!.channel,
        estimates.get(e.id)!.sector,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="intro">
        <h1>Events</h1>
        <p>
          Hypothetical changes replay each event’s daily market moves on{" "}
          {example ? "the example portfolio" : "your saved positions"}. Linked
          exposures reflect research themes, not proven effects.
        </p>
      </div>
      <div className="panel">
        <div className="filters">
          <label>
            <Search size={16} />
            <input
              type="search"
              placeholder="Search events, sources or dates"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={linkedOnly}
              onChange={(e) => filterLinked(e.target.checked)}
            />{" "}
            Linked exposures only
          </label>
          <select
            aria-label="Event category"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {["All categories", ...new Set(events.map((e) => e.type))].map(
              (t) => (
                <option key={t}>{t}</option>
              ),
            )}
          </select>
        </div>
        {results.map((e) => {
          const r = estimates.get(e.id)!;
          return (
            <button className="eventRow" key={e.id} onClick={() => open(e)}>
              <span>
                {date(e.date, true)}
                <small>{e.time ? et(e.time) : "Time unknown"}</small>
              </span>
              <span>
                <b>{e.title}</b>
                <small>
                  {e.publisher} · {r.channel} · {money(r.linkedUSD)} linked
                </small>
              </span>
              <span className="chip">{e.type}</span>
              <span className={"estimate " + tone(r.estimate ?? 0)}>
                {r.estimate === null ? "—" : money(r.estimate, true)}
                <small>Hypothetical</small>
              </span>
              <ChevronRight size={16} />
            </button>
          );
        })}
        {!results.length && (
          <div className="empty">No matches in the current event catalog.</div>
        )}
      </div>
    </>
  );
}

function MoveTable({
  market,
  moves,
  day,
  pick,
  s,
  all = false,
}: {
  market: Market;
  moves: Moves;
  day: string;
  pick: (s: Series) => void;
  s: Series;
  all?: boolean;
}) {
  return (
    <section className="panel tablePanel">
      <div className="row">
        <h2>{all ? "Market observations" : "Market reaction"}</h2>
        <small>{all ? "Daily references" : "Event window"}</small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Instrument</th>
              <th>Before</th>
              <th>After</th>
              <th>Change</th>
              <th>30 days</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((k) => {
              const m = moves[k];
              const end = m?.to.day ?? day;
              const line = market[k].filter(
                (p) => p.day <= end && p.day >= shift(end, -30),
              );
              return (
                <tr
                  key={k}
                  onClick={() => pick(k)}
                  className={s === k ? "selected" : ""}
                >
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(k);
                      }}
                    >
                      {names[k]}
                    </button>
                    <small>
                      {m
                        ? date(m.from.day) + " – " + date(m.to.day)
                        : "No interval"}
                    </small>
                  </td>
                  <td>{m ? level(k, m.from.value) : "—"}</td>
                  <td>{m ? level(k, m.to.value) : "—"}</td>
                  <td className={tone(m?.change ?? 0)}>
                    {m ? delta(k, m.change) : "—"}
                  </td>
                  <td>
                    <Spark line={line} s={k} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="tableNote">
        Daily par yields from US Treasury and reference rates from ECB
        statistics. Changes calculated by PolyIntel.
      </div>
    </section>
  );
}

function Evidence({
  event,
  moves,
  source,
}: {
  event: News;
  moves: Moves;
  source: (f: Feed, day: string) => string;
}) {
  const us = moves.BC_10YEAR,
    fx = moves.USD;
  const items = [
    {
      title: event.publisher,
      detail:
        (event.time ? et(event.time) : "Time unverified") +
        " · " +
        date(event.date, true),
      text:
        event.type === "Inflation"
          ? "Consumer Price Index release"
          : "Original announcement",
      icon: FileText,
      url: event.url,
    },
    {
      title: "US Treasury",
      detail: "Nominal & real yield curves",
      icon: Landmark,
      url: source("nominal", us?.to.day ?? event.date),
      text: us
        ? `10Y yield moved from ${level("BC_10YEAR", us.from.value)} to ${level("BC_10YEAR", us.to.value)}. Observations around 3:30 PM ET.`
        : "No clear Treasury interval.",
    },
    {
      title: "European Central Bank",
      detail: "Euro reference rates",
      icon: Database,
      url: source("fx", fx?.to.day ?? event.date),
      text: fx
        ? fx.from.day === event.date
          ? `The ${date(event.date)} FX sample likely preceded the release. The comparison ends ${date(fx.to.day)}.`
          : `The FX window runs from ${date(fx.from.day)} to ${date(fx.to.day)}. Times are approximate.`
        : "No clear FX interval.",
    },
  ];
  return (
    <section className="panel evidence">
      <h2>Evidence trail</h2>
      {items.map(({ icon: Icon, ...item }) => (
        <div className="evidenceRow" key={item.url}>
          <div>
            <Icon size={16} />
          </div>
          <div>
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.title} <ArrowUpRight size={14} />
            </a>
            <small>{item.detail}</small>
            <p>{item.text}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

function dataStatus(data: DeskData, market: Market, now: Date) {
  const checks = (Object.keys(fields) as Feed[]).map((f) => {
    const last = market[fields[f][0]].at(-1)?.day;
    return { f, last, stale: !last || last < due(now, f) };
  });
  const old = +now - Date.parse(data.snapshot.checked) > 36 * 3600000;
  return {
    checks,
    old,
    warning:
      old ||
      checks.some((c) => c.stale) ||
      data.error ||
      !!Object.keys(data.snapshot.errors).length,
  };
}

export default function Desk({ data }: { data: DeskData }) {
  const { snapshot, events } = data;
  const [tab, setTab] = useState<Tab>("Briefing"),
    [id, setId] = useState(initialEvent);
  const [s, setS] = useState<Series>("BC_10YEAR"),
    [modal, show] = useState<Dialog | null>(null);
  const [personal, bookSet] = useState<Position[] | null>(null),
    [scale, setScale] = useState(1);
  const [note, notice] = useState("");
  const [now, time] = useState(() => new Date(snapshot.checked));
  const market = useMemo(() => buildMarket(snapshot), [snapshot]);
  const latest = series.reduce(
    (d, k) => (market[k].at(-1)?.day! > d ? market[k].at(-1)!.day : d),
    "2022-01-03",
  );
  const [asof, setAsOf] = useState(latest);
  const event =
    events.find((e) => e.id === id) ??
    events.find((e) => e.id === initialEvent)!;
  const moves = useMemo(() => reactions(market, event), [market, event]);
  const book = personal ?? sample;
  const scenario = impact(book, moves, scale);
  const links = relevance(event, book);
  const status = dataStatus(data, market, now);
  const source = (f: Feed, d: string) =>
    snapshot.batches.find((b) => b.key === f + "-" + d.slice(0, 4))?.url ??
    event.url;
  const browsing = tab === "Markets";
  const day = browsing ? asof : event.date;
  const daily = useMemo(
    () =>
      Object.fromEntries(
        series.map((k) => {
          const line = market[k];
          const i = line.findIndex((p) => p.day === asof);
          return [k, change(k, line[i - 1], line[i])];
        }),
      ) as Moves,
    [asof, market],
  );
  const visible = browsing ? daily : moves;
  function save(next: Position[] | null) {
    try {
      if (next === null) localStorage.removeItem(storage);
      else localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      notice(
        "Browser storage unavailable. Changes will last for this session only.",
      );
    }
    bookSet(next);
    show(null);
  }
  function go(view: Tab, chosen = event) {
    setId(chosen.id);
    setTab(view);
    setScale(1);
    const url = new URL(location.href);
    url.searchParams.set("event", chosen.id);
    url.searchParams.set("view", view);
    window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }
  function open(e: News) {
    setS(relevance(e, book).focus);
    go("Briefing", e);
  }
  useEffect(() => {
    const restore = () => {
      const url = new URL(location.href),
        name = url.searchParams.get("view") as Tab;
      setTab(tabs.includes(name) ? name : "Briefing");
      setId(url.searchParams.get("event") || initialEvent);
      setScale(1);
    };
    restore();
    time(new Date());
    try {
      const saved = localStorage.getItem(storage);
      if (saved) {
        const p = JSON.parse(saved);
        if (validBook(p)) bookSet(p);
        else notice("Stored portfolio could not be read. Showing the example.");
      }
    } catch {
      notice("Local storage unavailable. Showing the example.");
    }
    const interval = setInterval(() => time(new Date()), 60000);
    window.addEventListener("popstate", restore);
    return () => {
      clearInterval(interval);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  function pick(k: Series) {
    setS(k);
    document.querySelector(".chart")?.scrollIntoView({ block: "nearest" });
  }
  const chart = (
    <Chart
      s={s}
      line={market[s]}
      move={visible[s]}
      event={browsing ? undefined : event}
      day={day}
      pick={setS}
      inspect={() => show("rows")}
    />
  );
  const scenarioPanel = (
    <Scenario
      {...{ book, moves, scale, setScale }}
      example={!personal}
      edit={() => show("edit")}
      info={() => show("method")}
    />
  );
  const nominal = moves.BC_10YEAR;
  const real = moves.TC_10YEAR;
  const split =
    nominal &&
    real &&
    nominal.from.day === real.from.day &&
    nominal.to.day === real.to.day
      ? `The 10Y nominal move (${delta("BC_10YEAR", nominal.change)}) comprises ${delta("TC_10YEAR", real.change)} in real yields and ${delta("BC_10YEAR", nominal.change - real.change)} in the nominal–real spread. Risk premia can also affect this spread.`
      : null;
  const similar = events
    .filter((e) => e.type === event.type && e.date < event.date)
    .slice(0, 4);
  const focus = visible[s];
  const same = [...events].filter(
    (e) => e.id !== event.id && e.date === event.date,
  );
  const lead = [...scenario.entries].sort(
    (a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0),
  )[0];
  const brief =
    lead && scenario.net !== null && lead.delta
      ? `${label(lead.factor)} contributes the largest modeled change (${money(lead.delta, true)}). ${money(scenario.exposed)} of ${money(scenario.total)} is mapped to rate or currency moves.`
      : scenario.net === null
        ? "A full estimate requires a portfolio and clear observation windows for its exposures."
        : "No modeled exposure changes under this scenario.";
  const at = focus?.to.day ?? day;
  const rows = market[s]
    .filter((p) => p.day <= at)
    .slice(-120)
    .reverse();
  function download() {
    const output = {
      title: event.title,
      source: event,
      method: "Daily bracketing v1 · Historical reconstruction",
      revision: data.revision,
      checked: snapshot.checked,
      researchChannels: links,
      yieldBreakdown: split,
      earlierEvents: similar.map((e) => ({
        event: e,
        scenarioUSD: impact(book, reactions(market, e), scale).net,
      })),
      scenario: {
        hypothetical: true,
        example: !personal,
        scale,
        base: "USD",
        ...scenario,
        brief,
        assumptions:
          "Modified duration × negative yield change in decimal units. Foreign cash uses changes in USD per currency. Asynchronous daily samples. No causal inference.",
      },
      observations: series.map((k) => ({
        instrument: names[k],
        field: k,
        unit: feedOf(k) === "fx" ? "percent" : "bp",
        move: moves[k],
        prior: rarity(k, market[k], moves[k]),
        source: source(feedOf(k), moves[k]?.to.day ?? event.date),
      })),
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(output, null, 2)], { type: "application/json" }),
    );
    link.download = "polyintel-" + event.id + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    show(null);
  }
  return (
    <>
      <header>
        <div className="bar wrap">
          <button className="brand" onClick={() => go("Briefing")}>
            <svg
              width="30"
              height="32"
              viewBox="0 0 30 32"
              fill="currentColor"
              aria-hidden
            >
              <path d="M1 12 8 8v19l-7 4zM11 6l7-4v19l-7 4zM21 2h1a8 8 0 0 1 0 16h-1z" />
            </svg>
            PolyIntel
          </button>
          <nav aria-label="Primary">
            {tabs.map((t, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={t}
                  aria-current={tab === t ? "page" : undefined}
                  onClick={() => go(t)}
                >
                  <Icon size={16} />
                  {t}
                </button>
              );
            })}
          </nav>
          <div className="utility">
            <button onClick={() => show("data")}>
              <i className={status.warning ? "stale" : ""} />
              {status.warning ? "Check data" : "Data sources"}
            </button>
            <button
              className="icon"
              aria-label="About PolyIntel"
              onClick={() => show("help")}
            >
              <CircleHelp size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {note && <p role="alert">{note}</p>}
        {status.warning && (
          <button className="alert" onClick={() => show("data")}>
            Delayed or stale feeds · Showing last saved data. Check sources{" "}
            <ChevronRight size={15} />
          </button>
        )}
        {tab === "Events" ? (
          <EventList
            events={events}
            open={open}
            book={book}
            example={!personal}
            market={market}
          />
        ) : browsing ? (
          <>
            <div className="intro row">
              <div>
                <h1>Markets</h1>
                <p>
                  Daily reference levels and changes from the previous session.
                </p>
              </div>
              <input
                aria-label="Market date"
                type="date"
                min="2022-01-03"
                max={latest}
                value={asof}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    setAsOf(e.target.value);
                }}
              />
            </div>
            <div className="marketPage">
              {chart}
              <MoveTable {...{ market, day, pick, s }} moves={daily} all />
            </div>
          </>
        ) : tab === "Portfolio" ? (
          <>
            <div className="intro row">
              <div>
                <h1>{personal ? "My portfolio" : "Example portfolio"}</h1>
                <p>
                  USD risk exposures ·{" "}
                  {personal
                    ? "Saved on this device"
                    : "Illustrative values for exploring the desk"}
                </p>
              </div>
              <button className="primary" onClick={() => show("edit")}>
                <PenLine size={16} />
                Edit portfolio
              </button>
            </div>
            <div className="grid">
              <div className="stack">
                <section className="panel tablePanel">
                  <div className="row">
                    <h2>Positions</h2>
                    <b>{money(scenario.total)}</b>
                  </div>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Exposure</th>
                          <th>USD value</th>
                          <th>Weight</th>
                          <th>Mod. duration</th>
                        </tr>
                      </thead>
                      <tbody>
                        {book.map((p, i) => (
                          <tr key={i}>
                            <td>{label(p.factor)}</td>
                            <td>{money(p.usd)}</td>
                            <td>
                              {((p.usd / scenario.total) * 100).toFixed(1)}%
                            </td>
                            <td>{p.duration || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!book.length && (
                    <p className="empty">Add a position to get started.</p>
                  )}
                </section>
                <section className="panel">
                  <h2>Applied event</h2>
                  <button className="eventLink" onClick={() => open(event)}>
                    {event.title} <ArrowRight size={16} />
                  </button>
                  <p>{brief}</p>
                  <button className="link" onClick={() => go("Events")}>
                    Choose another event
                  </button>
                </section>
              </div>
              {scenarioPanel}
            </div>
          </>
        ) : (
          <>
            <div className="intro row">
              <div>
                <div className="meta">
                  <span className="chip">
                    <Layers3 size={13} /> Historical briefing
                  </span>
                  <span>{date(event.date, true, true)}</span>
                  {event.time && (
                    <>
                      <i />
                      {et(event.time)}
                    </>
                  )}
                </div>
                <h1>{event.title}</h1>
                <p>
                  {event.summary}{" "}
                  <a href={event.url} target="_blank" rel="noreferrer">
                    {event.type === "Inflation" ? "BLS" : "Source"}{" "}
                    <ArrowUpRight size={13} />
                  </a>
                </p>
              </div>
              <div className="actions">
                <button onClick={() => go("Events")}>
                  <CalendarDays size={16} />
                  Change event
                  <ChevronDown size={14} />
                </button>
                <button className="primary" onClick={() => show("export")}>
                  <ArrowDownToLine size={16} />
                  Export brief
                </button>
              </div>
            </div>
            {!event.time && (
              <div className="timing">
                Publication time unverified. Event reactions and related
                scenarios are unavailable.{" "}
                <button
                  className="link"
                  onClick={() => {
                    setAsOf(event.date);
                    go("Markets");
                  }}
                >
                  Inspect the day’s markets <ArrowRight size={14} />
                </button>
              </div>
            )}
            <div className="grid">
              {chart}
              {scenarioPanel}
              <div className="stack">
                <MoveTable {...{ market, moves, day, pick, s }} />
                {similar.length > 0 && (
                  <section className="panel">
                    <h2>Earlier releases · {event.type}</h2>
                    <p>
                      Changes in {names[s]} and the hypothetical portfolio
                      result using the selected scenario.
                    </p>
                    {similar.map((e) => {
                      const priorMoves = reactions(market, e);
                      const m = priorMoves[s];
                      const result = impact(book, priorMoves, scale).net;
                      return (
                        <button
                          key={e.id}
                          className="prior"
                          onClick={() => open(e)}
                        >
                          <small>{date(e.date, true)}</small>
                          <span>
                            {e.title}
                            <small className="priorEstimate">
                              {result === null
                                ? "No scenario available"
                                : money(result, true) + " portfolio"}
                            </small>
                          </span>
                          <b className={tone(m?.change ?? 0)}>
                            {m ? delta(s, m.change) : "—"}
                          </b>
                          <ChevronRight size={15} />
                        </button>
                      );
                    })}
                  </section>
                )}
              </div>
              <div className="stack">
                <Evidence {...{ event, moves, source }} />
                <section className="panel">
                  <h2>Portfolio readout</h2>
                  <p>{brief}</p>
                  <h3>{links.channel}</h3>
                  <p>
                    {money(links.linkedUSD)} linked
                    {links.factors.length
                      ? " · " + links.factors.map(label).join(", ")
                      : ""}
                    . The scenario also includes moves outside this theme.
                  </p>
                  <p>
                    <b>Sector to investigate · {links.sector}</b>
                    <br />
                    {links.question}
                  </p>
                  {split && <p>{split}</p>}
                  <p>
                    These windows can include other developments. Daily data
                    cannot isolate the effect of this release.
                  </p>
                  {same.map((e) => (
                    <button key={e.id} className="link" onClick={() => open(e)}>
                      Same day · {e.title}
                    </button>
                  ))}
                  <button className="link" onClick={() => go("Portfolio")}>
                    Review exposures <ArrowRight size={15} />
                  </button>
                </section>
              </div>
            </div>
          </>
        )}
        <footer>
          <span>PolyIntel · Historical research</span>
          <button onClick={() => show("data")}>
            Daily data · {date(latest, true)} <Database size={13} />
          </button>
        </footer>
      </main>
      {modal && (
        <Modal title={dialogs[modal]} close={() => show(null)}>
          {modal === "edit" ? (
            <Editor
              book={book}
              example={!personal}
              save={save}
              cancel={() => show(null)}
            />
          ) : modal === "method" ? (
            <Method />
          ) : modal === "data" ? (
            <div className="prose">
              <p>
                Historical snapshot ·{" "}
                {data.offline ? "Bundled archive" : "Local database"}
                <br />
                Last check {new Date(snapshot.checked).toUTCString()} ·{" "}
                {status.old ? "Stale" : "Checked within 36h"}
              </p>
              {data.error && (
                <p>Database unavailable. Using bundled archive.</p>
              )}
              {status.checks.map(({ f, last, stale }) => (
                <div className="sourceRow" key={f}>
                  <a
                    href={source(f, last ?? day)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {providers[f]} <ExternalLink size={14} />
                  </a>
                  <small>
                    {stale ? "Delayed" : "Daily"} · {last ?? "Unavailable"} ·{" "}
                    {market[fields[f][0]].length} sessions
                  </small>
                </div>
              ))}
              <div className="sourceRow">
                <a
                  href="https://www.federalreserve.gov/feeds/press_monetary.xml"
                  target="_blank"
                  rel="noreferrer"
                >
                  Federal Reserve news <ExternalLink size={14} />
                </a>
                <small>
                  RSS · Latest publication{" "}
                  {snapshot.batches.find((b) => b.key === "fed")?.events[0]
                    ?.date ?? "Unavailable"}
                </small>
              </div>
              {Object.entries(snapshot.errors).map(([key, v]) => (
                <p key={key}>
                  {key} · {v}
                </p>
              ))}
              <p>
                Daily references, never live quotes. Statistics from the ECB and
                US Treasury. All changes and scenarios are calculated by
                PolyIntel. Other events are curated from linked original
                releases. Coverage is selective.
              </p>
              <small>
                Revision {data.revision.slice(0, 12)} · Refresh this page after
                a feed sync.
              </small>
            </div>
          ) : modal === "help" ? (
            <div className="prose">
              <p>
                Start with an event. Select an instrument to see the daily
                observations surrounding its release. The shaded marker
                identifies the selected observation. Compare it with the 120
                preceding session intervals.
              </p>
              <p>
                Edit the example portfolio to model your own exposures. Open
                Markets for daily reference prices by date, or Events to
                investigate another release.
              </p>
              <Method />
            </div>
          ) : modal === "export" ? (
            <div className="prose">
              <p>
                {event.title} · {date(event.date, true)}
              </p>
              <p>{brief}</p>
              <p>
                Includes{" "}
                {personal ? "your entered holdings" : "the example portfolio"},
                the{" "}
                {scale === 1
                  ? "replay"
                  : scale === 0.5
                    ? "half-move"
                    : "reverse"}{" "}
                scenario and source links. Files are created on your device.
              </p>
              <div className="actions">
                <button
                  onClick={() => {
                    show(null);
                    setTimeout(() => window.print(), 150);
                  }}
                >
                  Print / PDF
                </button>
                <button className="primary" onClick={download}>
                  Download JSON
                </button>
              </div>
            </div>
          ) : (
            <div className="prose">
              <h3>
                {names[s]} · {s}
              </h3>
              <p>
                {feedOf(s) === "fx"
                  ? "ECB reference rates · units per euro"
                  : "US Treasury par yields · percent"}{" "}
                · Through {date(at, true)}.{" "}
                <a
                  href={source(feedOf(s), at)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Source file <ExternalLink size={13} />
                </a>
              </p>
              <p>
                Move counts compare absolute daily changes, including ties, over
                the preceding 120 intervals. At least 100 valid changes are
                required.
              </p>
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
                    const m = change(s, rows[i + 1], r);
                    return (
                      <tr key={r.day}>
                        <td>
                          <a
                            href={source(feedOf(s), r.day)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {date(r.day, true)}
                          </a>
                        </td>
                        <td>{level(s, r.value)}</td>
                        <td>{m ? delta(s, m.change) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
