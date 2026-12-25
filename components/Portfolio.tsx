"use client";
import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import {
  bond,
  factors,
  impact,
  validBook,
  type Factor,
  type Position,
  type Moves,
} from "../src/analysis";
import { label, money, percent, tone } from "./format";

export function Scenario({
  book,
  example,
  moves,
  edit,
  scale,
  setScale,
  info,
}: {
  book: Position[];
  example: boolean;
  moves: Moves;
  edit: () => void;
  scale: number;
  setScale: (v: number) => void;
  info: () => void;
}) {
  const { net, total, entries } = impact(book, moves, scale);
  const largest = Math.max(1, ...entries.map((p) => Math.abs(p.delta ?? 0)));
  return (
    <section className="panel scenario">
      <div className="row">
        <h2>
          <BriefcaseBusiness size={18} />
          Portfolio impact
        </h2>
        <button className="link" onClick={edit}>
          <PenLine size={13} /> Edit
        </button>
      </div>
      <div className="simulation">
        Hypothetical change <span>·</span>{" "}
        {example ? "Example portfolio" : "My portfolio"}
      </div>
      <div className="quote">
        {net === null ? "—" : money(net, true)}
        {net !== null && (
          <span className={"tag " + tone(net)}>
            {percent((100 * net) / total)}
          </span>
        )}
      </div>
      <div className="segments scales">
        {[1, 0.5, -1].map((v, i) => (
          <button
            key={i}
            aria-pressed={scale === v}
            onClick={() => setScale(v)}
          >
            {["Replay", "Half move", "Reverse"][i]}
          </button>
        ))}
      </div>
      {entries.length ? (
        <div className="contributions">
          {entries.map((p, i) => (
            <div key={i}>
              <span>{label(p.factor)}</span>
              <i>
                {p.delta !== null && (
                  <em
                    style={{
                      width: (Math.abs(p.delta) / largest) * 100 + "%",
                      background: p.delta < 0 ? "var(--red)" : "var(--green)",
                    }}
                  />
                )}
              </i>
              <strong className={tone(p.delta ?? 0)}>
                {p.delta === null ? "N/A" : money(p.delta, true)}
              </strong>
            </div>
          ))}
        </div>
      ) : (
        <button className="link setup" onClick={edit}>
          Add positions to model this event <ArrowRight size={15} />
        </button>
      )}
      <div className="chartFoot">
        <span>
          {net === null && total
            ? "Incomplete pricing window"
            : money(total) + " portfolio"}
        </span>
        <button className="link" onClick={info}>
          How it works
        </button>
      </div>
    </section>
  );
}
export function Editor({
  book,
  example,
  save,
  cancel,
}: {
  book: Position[];
  example: boolean;
  save: (p: Position[] | null) => void;
  cancel: () => void;
}) {
  const [draft, change] = useState(book);
  const update = (i: number, p: Partial<Position>) =>
    change(draft.map((v, j) => (i === j ? { ...v, ...p } : v)));
  const total = draft.reduce((n, p) => n + p.usd, 0);
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (validBook(draft)) save(draft);
      }}
    >
      <p>
        {example
          ? "These values are illustrative. Replace them with your own exposures. "
          : ""}
        Holdings stay in this browser. Enter market values in USD, including for
        foreign cash.
      </p>
      <div className="row">
        <button type="button" className="link" onClick={() => change([])}>
          Clear positions
        </button>
        <button type="button" className="link" onClick={() => save(null)}>
          Use example
        </button>
      </div>
      <div className="formGrid muted">
        <span>Exposure</span>
        <span>Value ($)</span>
        <span>Duration</span>
      </div>
      {draft.map((p, i) => (
        <div className="formGrid" key={i}>
          <select
            aria-label={"Exposure " + (i + 1)}
            value={p.factor}
            onChange={(e) => {
              const factor = e.target.value as Factor;
              update(i, {
                factor,
                duration: factor === p.factor ? p.duration : 0,
              });
            }}
          >
            {factors.map((f) => (
              <option key={f} value={f}>
                {label(f)}
              </option>
            ))}
          </select>
          <input
            aria-label={"Value " + (i + 1)}
            required
            type="number"
            min="0.01"
            max="1000000000000"
            step="0.01"
            value={p.usd || ""}
            onChange={(e) => update(i, { usd: Number(e.target.value) })}
          />
          {bond(p.factor) ? (
            <input
              aria-label={"Modified duration " + (i + 1)}
              type="number"
              required
              min=".01"
              max="50"
              step=".01"
              value={p.duration || ""}
              onChange={(e) => update(i, { duration: Number(e.target.value) })}
            />
          ) : (
            <span>—</span>
          )}
          <button
            type="button"
            className="icon"
            aria-label={"Remove " + label(p.factor)}
            onClick={() => change(draft.filter((_, j) => j !== i))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="link"
        disabled={draft.length >= 30}
        onClick={() =>
          change([...draft, { factor: "Cash", duration: 0, usd: 0 }])
        }
      >
        <Plus size={16} /> Add position
      </button>
      <p>
        Choose the closest benchmark for each bond exposure and enter its
        modified duration in years. Cash uses FX changes only. This model
        excludes stock and credit returns.
      </p>
      <div className="row footer">
        <strong>{money(total)}</strong>
        <div className="actions">
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button className="primary" type="submit">
            Save portfolio
          </button>
        </div>
      </div>
    </form>
  );
}

export function Method() {
  return (
    <div className="prose">
      <h3>Illustrative stress test</h3>
      <p>
        Replay applies the historical changes below to your entered USD values.
        Half move halves each estimated contribution. Reverse flips the sign of
        each shock. The result is a hypothetical first-order estimate, unrelated
        to actual account performance.
      </p>
      <h3>Fixed income</h3>
      <p>
        Change ≈ −USD value × modified duration × yield move in bp ÷ 10,000. We
        use nominal or real par yields as selected. This excludes carry,
        convexity, inflation indexation and credit spreads.{" "}
        <a
          href="https://syndication.finra.org/content/duration-what-interest-rate-hike-could-do-to-your-bond-portfolio"
          target="_blank"
          rel="noreferrer"
        >
          Duration reference
        </a>
      </p>
      <h3>Foreign cash</h3>
      <p>
        Each holding uses the percentage change in USD per currency unit. GBP
        and JPY use EUR/USD divided by the matching ECB euro reference rate. USD
        cash is unchanged.
      </p>
      <h3>Different observation windows</h3>
      <p>
        We use consecutive samples around the publication, estimating ECB
        sampling at 14:00–14:25 Frankfurt time and US yields at 15:20–15:40 New
        York time on ordinary days. Dates can differ across assets. Unknown
        release times, missing data or ambiguous overlap can prevent an
        estimate.
      </p>
      <p>
        The total combines asynchronous shocks. Other events may contribute to
        any move. Daily reference rates cannot isolate an announcement’s effect.
      </p>
    </div>
  );
}
