"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, MoveDownRight, MoveUpRight } from "lucide-react";
import {
  eventDay,
  feedOf,
  isYield,
  names,
  series,
  shift,
  type News,
  type Series,
} from "../src/model";
import { prev, rarity, type Move, type Point } from "../src/analysis";
import { date, delta, level, tone } from "./format";

function path(
  points: Point[],
  s: Series,
  x: (p: Point, i: number) => number,
  y: (p: Point) => number,
) {
  return points
    .map(
      (p, i) =>
        (i === 0 || prev(p.day, feedOf(s)) !== points[i - 1].day ? "M" : "L") +
        x(p, i).toFixed(2) +
        " " +
        y(p).toFixed(2),
    )
    .join(" ");
}

export function Spark({ line, s }: { line: Point[]; s: Series }) {
  const values = line.map((p) => p.value);
  const min = Math.min(...values),
    span = Math.max(...values) - min || 1;
  return (
    <svg className="spark" viewBox="0 0 92 26" aria-hidden>
      <path
        d={path(
          line,
          s,
          (_p, i) => 1 + (90 * i) / Math.max(1, line.length - 1),
          (p) => 24 - (22 * (p.value - min)) / span,
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type Props = {
  s: Series;
  line: Point[];
  move: Move | null;
  event?: News;
  day: string;
  pick: (s: Series) => void;
  inspect: () => void;
  flags?: Set<string>
  jump?:(day:string)=>void
};
export default function Chart({
  s,
  line,
  move,
  event,
  day,
  pick,
  inspect,
  flags,jump,
}: Props) {
  const [period, setPeriod] = useState(90);
  const [cursor, focus] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(700);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(Math.max(200, entry.contentRect.width)),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => focus(null), [s, day, period]);
  const end = event && !jump ? shift(day, Math.round(period * 0.22)) : day;
  const start = shift(end, -period);
  const points = line.filter((p) => p.day >= start && p.day <= end);
  const chosen = move?.to ?? points.filter((p) => p.day <= day).at(-1);
  const metric = rarity(s, line, move);
  const values = points.map((p) => p.value);
  const min = Math.min(...values),
    max = Math.max(...values);
  const range = max - min || 0.01;
  const scale = 10 ** Math.floor(Math.log10(range / 4));
  const step =
    ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * scale >= range / 4) ??
      10) * scale;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step + (max === min ? step : 0);
  const ticks = Array.from(
    { length: Math.max(0, Math.round((high - low) / step) + 1) },
    (_, i) => low + i * step,
  );
  const left = !isYield(s) ? 62 : 47;
  const right = width - 16,
    height = 234,
    bottom = height - 32,
    top = 17;
  const first = points[0]?.day,
    last = points.at(-1)?.day ?? day;
  const xDay = (d: string) =>
    left +
    ((right - left) * (Date.parse(d) - Date.parse(first))) /
      Math.max(86400000, Date.parse(last) - Date.parse(first));
  const x = (p: Point) => xDay(p.day);
  const y = (p: Point) =>
    bottom - ((p.value - low) / (high - low)) * (bottom - top);
  const linePath = path(points, s, x, y);
  const active = cursor === null ? undefined : points[cursor];
  const splits = Math.min(points.length - 1, width < 500 ? 3 : 6);
  const markerDay = event ? eventDay(event) : null;
  const marker =
    markerDay && markerDay >= first && markerDay <= last ? xDay(markerDay) : null;
  const highlight = move?.to;
  const decimals = Math.min(
    5,
    Math.max(
      2,
      Math.ceil(-Math.log10(step)) + (Number.isInteger(step * 100) ? 0 : 1),
    ),
  );
  const arrow =
    move && move.change !== 0 ? (
      move.change < 0 ? (
        <MoveDownRight />
      ) : (
        <MoveUpRight />
      )
    ) : null;
  return (
    <section className="panel chart" aria-label="Market reaction">
      <div className="row chartHead">
        <label className="selectTitle">
          {names[s]} <ChevronDown size={16} />
          <select
            aria-label="Chart instrument"
            value={s}
            onChange={(e) => pick(e.target.value as Series)}
          >
            {series.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="segments">
          {[30, 90, 180, 365].map((n, i) => (
            <button
              key={n}
              aria-pressed={period === n}
              onClick={() => setPeriod(n)}
            >
              {["1M", "3M", "6M", "1Y"][i]}
            </button>
          ))}
        </div>
      </div>
      <div className="quote">
        {chosen ? level(s, chosen.value) : "—"}
        {move && (
          <span className={"tag " + tone(move.change)}>
            {arrow}
            {delta(s, move.change)}
          </span>
        )}
        <small>
          {move
            ? date(move.from.day) + " – " + date(move.to.day, true)
            : chosen
              ? "As of " + date(chosen.day, true)
              : "Unavailable"}
        </small>
      </div>
      <div className="plot" ref={ref}>
        {points.length < 2 ? (
          <div className="empty">No chart for this window</div>
        ) : (
          <svg
            role="img"
            aria-label={
              names[s] +
              " daily observations, " +
              date(first, true) +
              " through " +
              date(last, true) +
              ". Use arrow keys to inspect."
            }
            width="100%"
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            tabIndex={0}
            onKeyDown={(e) => {
              if(e.key==="Enter"&&active)jump?.(active.day)
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                focus(
                  Math.max(
                    0,
                    Math.min(
                      points.length - 1,
                      (cursor ?? points.length - 1) +
                        (e.key === "ArrowRight" ? 1 : -1),
                    ),
                  ),
                );
              }
              if (e.key === "Escape") focus(null);
            }}
            onClick={e=>{
              if(!jump)return
              const pos=e.clientX-e.currentTarget.getBoundingClientRect().left
              jump(points.reduce((best,p)=>Math.abs(x(p)-pos)<Math.abs(x(best)-pos)?p:best).day)
            }}
            onPointerMove={(e) => {
              const pos =
                e.clientX - e.currentTarget.getBoundingClientRect().left;
              focus(
                points.reduce(
                  (i, p, j) =>
                    Math.abs(x(p) - pos) < Math.abs(x(points[i]) - pos) ? j : i,
                  0,
                ),
              );
            }}
            onBlur={() => focus(null)}
            onPointerLeave={() => focus(null)}
          >
            {ticks.map((v, i) => {
              const at = y({ day, value: v });
              return (
                <g key={i}>
                  <line
                    x1={left}
                    x2={right}
                    y1={at}
                    y2={at}
                    stroke="#e8eaef"
                    strokeDasharray="3 3"
                  />
                  <text x={0} y={at + 4}>
                    {feedOf(s)==="crypto"?"$":feedOf(s)==="india"?"₹":""}
                    {v.toFixed(feedOf(s)==="crypto"&&step>=1?0:decimals)}
                    {isYield(s) ? "%" : ""}
                  </text>
                </g>
              );
            })}
            {Array.from({ length: splits + 1 }, (_, i) => {
              const p = points[Math.round(((points.length - 1) * i) / splits)];
              return (
                <text
                  key={i}
                  x={x(p)}
                  y={height - 4}
                  textAnchor={
                    i === 0 ? "start" : i === splits ? "end" : "middle"
                  }
                >
                  {date(p.day)}
                </text>
              );
            })}
            {linePath.split("M").length === 2 && (
              <path
                fill="#017d7b"
                opacity=".045"
                d={linePath + ` L${right} ${bottom} H${left} Z`}
              />
            )}
            <path
              d={linePath}
              fill="none"
              stroke="#007976"
              strokeWidth="2.35"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {flags&&points.filter(p=>flags.has(p.day)).map(p=><circle key={p.day} cx={x(p)} cy={y(p)} r={5} fill="#bd640e" stroke="white" strokeWidth={2}/>)}
            {marker !== null && (
              <g>
                <line
                  x1={marker}
                  x2={marker}
                  y1={26}
                  y2={bottom}
                  stroke="#388f91"
                  strokeWidth="1.3"
                  strokeDasharray="4 4"
                />
                <rect
                  x={Math.max(left, Math.min(right - 86, marker - 43))}
                  y={4}
                  width="86"
                  height={24}
                  rx="5"
                  fill="#e3f4f2"
                  stroke="#b9dfdc"
                />
                <text
                  className="flag"
                  x={Math.max(left + 43, Math.min(right - 43, marker))}
                  y={20}
                  textAnchor="middle"
                >
                  {event?.type === "Inflation" ? "CPI release" : "Event date"}
                </text>
              </g>
            )}
            {highlight && highlight.day >= first && highlight.day <= last && (
              <g>
                <circle
                  cx={x(highlight)}
                  cy={y(highlight)}
                  r="10"
                  fill={flags?.has(highlight.day)?"#bd640e":"#007976"}
                  opacity=".14"
                />
                <circle
                  cx={x(highlight)}
                  cy={y(highlight)}
                  r="5"
                  fill={flags?.has(highlight.day)?"#bd640e":"#007976"}
                  stroke="white"
                  strokeWidth="2"
                />
              </g>
            )}
            {active && (
              <g>
                <line
                  x1={x(active)}
                  x2={x(active)}
                  y1={top}
                  y2={bottom}
                  stroke="#6f7482"
                />
                <circle cx={x(active)} cy={y(active)} r="4" fill="#123943" />
              </g>
            )}
          </svg>
        )}
        {active && (
          <div
            role="status"
            className="tip"
            style={{ left: Math.max(0, Math.min(width - 140, x(active) - 62)) }}
          >
            {date(active.day, true)}
            <strong>{level(s, active.value)}</strong>
            {jump&&<span>{flags?.has(active.day)?"Unusual · ":""}Open session</span>}
          </div>
        )}
      </div>
      <div className="chartFoot">
        <span>
          {metric?.flag&&<strong className="hit">Unusual · </strong>}{metric ? (
            <>
              <b>
                {metric.count} of {metric.n}
              </b>{" "}
              prior moves were as large
            </>
          ) : move ? (
            "Insufficient prior history"
          ) : (
            "No verified interval for this selection"
          )}
        </span>
        <button className="link" onClick={inspect}>
          View data
        </button>
      </div>
    </section>
  );
}
