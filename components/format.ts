import { feedOf, names, isYield, type Series } from "../src/model";
import type { Factor } from "../src/analysis";

// Intl formatters are expensive to build and are called on every render.
const dates = new Map<string, Intl.DateTimeFormat>();
const clocks = new Map<string, Intl.DateTimeFormat>();
const currencies = new Map<number, Intl.NumberFormat>();
const zoneLabels: Record<string, string> = {
  "America/New_York": "ET",
  "Europe/Berlin": "Frankfurt time",
  "Asia/Kolkata": "IST",
  UTC: "UTC",
};

export function date(d: string, year = false, full = false) {
  const key = (year ? "y" : "") + (full ? "f" : "");
  let f = dates.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      month: full ? "long" : "short",
      day: "numeric",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    });
    dates.set(key, f);
  }
  return f.format(new Date(d));
}
export function clockAt(time: string, timeZone: string) {
  let f = clocks.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });
    clocks.set(timeZone, f);
  }
  return f.format(new Date(time)) + " " + (zoneLabels[timeZone] ?? timeZone);
}
export const et = (time: string) => clockAt(time, "America/New_York");
export const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
export const money = (v: number, signed = false) => {
  const digits = Math.abs(v) > 0 && Math.abs(v) < 1 ? 2 : 0;
  let f = currencies.get(digits);
  if (!f) {
    f = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: digits,
    });
    currencies.set(digits, f);
  }
  return (signed ? sign(v) : "") + f.format(Math.abs(v));
};
export const percent = (v: number) => sign(v) + Math.abs(v).toFixed(2) + "%";
export const level = (s: Series, v: number) =>
  feedOf(s) === "crypto"
    ? "$" +
      v.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : feedOf(s) === "india"
      ? "₹" + v.toFixed(5)
      : feedOf(s) === "fx"
        ? v.toFixed(s === "JPY" ? 2 : s === "GBP" ? 5 : 4)
        : v.toFixed(2) + "%";
export const delta = (s: Series, v: number) =>
  !isYield(s)
    ? percent(v)
    : sign(v) + Number(Math.abs(v).toFixed(3)) + " bp";
export const tone = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const label = (k: Factor) =>
  k === "Cash"
    ? "USD cash"
    : ["EUR", "GBP", "JPY"].includes(k)
      ? k + " cash"
      : names[k as Series];
