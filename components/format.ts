import { feedOf, names, type Series } from "../src/model";
import type { Factor } from "../src/analysis";

export function date(d: string, year = false, full = false) {
  return new Date(d).toLocaleDateString("en-US", {
    month: full ? "long" : "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
}
export function et(time: string) {
  return (
    new Date(time).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    }) + " ET"
  );
}
export const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
export const money = (v: number, signed = false) =>
  (signed ? sign(v) : "") +
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(v) > 0 && Math.abs(v) < 1 ? 2 : 0,
  }).format(Math.abs(v));
export const percent = (v: number) => sign(v) + Math.abs(v).toFixed(2) + "%";
export const level = (s: Series, v: number) =>
  feedOf(s) === "fx"
    ? v.toFixed(s === "JPY" ? 2 : s === "GBP" ? 5 : 4)
    : v.toFixed(2) + "%";
export const delta = (s: Series, v: number) =>
  feedOf(s) === "fx"
    ? percent(v)
    : sign(v) + Number(Math.abs(v).toFixed(3)) + " bp";
export const tone = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const label = (k: Factor) =>
  k === "Cash"
    ? "USD cash"
    : ["EUR", "GBP", "JPY"].includes(k)
      ? k + " cash"
      : names[k as Series];
