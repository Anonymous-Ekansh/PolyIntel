export const fields = {
  nominal: ["BC_2YEAR", "BC_5YEAR", "BC_10YEAR", "BC_30YEAR"],
  real: ["TC_5YEAR", "TC_10YEAR"],
  fx: ["USD", "GBP", "JPY"],
  india:["NIFTY50","NEXT50","BANK"],
  crypto:["BTC","ETH"],
} as const;
export type Feed = keyof typeof fields;
export type Series = (typeof fields)[Feed][number];
export const series = Object.values(fields).flat();
export const names: Record<Series, string> = {
  BC_2YEAR: "US 2Y Treasury",
  BC_5YEAR: "US 5Y Treasury",
  BC_10YEAR: "US 10Y Treasury",
  BC_30YEAR: "US 30Y Treasury",
  TC_5YEAR: "US 5Y real yield",
  TC_10YEAR: "US 10Y real yield",
  USD: "EUR/USD",
  GBP: "EUR/GBP",
  JPY: "EUR/JPY",
  NIFTY50:"Nifty 50 fund", NEXT50:"Nifty Next 50 fund",BANK:"Nifty Bank fund",
  BTC:"Bitcoin", ETH:"Ethereum",
};
export function feedOf(s: Series): Feed {
  return (Object.keys(fields) as Feed[]).find(k=>(fields[k] as readonly string[]).includes(s))!
}
export const isYield=(s:Series)=>s.startsWith("BC_")||s.startsWith("TC_")
export const funds={
 NIFTY50:{id:120716,isin:"INF789F01XA0",name:"UTI Nifty 50 Index Fund"},
 NEXT50:{id:143341,isin:"INF789FC12T1",name:"UTI Nifty Next 50 Index Fund"},
 BANK:{id:147620,isin:"INF247L01890",name:"Motilal Oswal Nifty Bank Index Fund"}
}
export const fundURL=(id:number)=>"https://api.mfapi.in/mf/"+id
export const attribution=(k:Series)=> k in funds?funds[k as keyof typeof funds].name+" · Direct Growth NAV via MFapi":feedOf(k)==="crypto"?"Coin Metrics Community · PriceUSD":feedOf(k)==="fx"?"ECB statistics":"US Treasury"
export type News = {
  id: string;
  date: string;
  time: string | null;
  title: string;
  summary: string;
  url: string;
  publisher: string;
  type:
    | "Inflation"
    | "Central banks"
    | "Fiscal policy"
    | "Banking"
    | "India"
    | "Crypto"
    | "Policy news"
    | "Geopolitics";
};
// Release clocks use the publisher's market zone where the catalog knows it.
export const eventZone = (e: News) =>
  e.type === "India" ? "Asia/Kolkata" : e.type === "Crypto" ? "UTC" : "America/New_York";
export const eventDay = (e: News) =>
  e.time ? dayAt(new Date(e.time), eventZone(e)) : e.date;
export const eventClock = (e: News) =>
  e.time ? clock(new Date(e.time), eventZone(e)) : null;
export type Row = [date: string, ...values: string[]];
export type Batch = {
  key: string;
  url: string;
  seen: string;
  hash: string;
  rows: Row[];
  events: News[];
};
export type Snapshot = {
  version: string;
  checked: string;
  batches: Batch[];
  errors: Record<string, string>;
};
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const shift = (date: string, days: number) =>
  iso(new Date(Date.parse(date) + days * 86400000));
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string, mode: "date" | "clock") {
  const key = timeZone + mode;
  if (!formatters.has(key))
    formatters.set(
      key,
      new Intl.DateTimeFormat(
        "en-GB",
        mode === "date"
          ? {
              timeZone,
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }
          : { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
      ),
    );
  return formatters.get(key)!;
}
export function dayAt(d: Date, timeZone: string) {
  const parts = formatter(timeZone, "date").formatToParts(d);
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)!.value)
    .join("-");
}
export const zone = (feed: Feed) =>
  feed === "crypto"?"UTC":feed==="india"?"Asia/Kolkata":feed === "fx" ? "Europe/Berlin" : "America/New_York";
export function clock(d: Date, timeZone: string) {
  return formatter(timeZone, "clock").format(d);
}
