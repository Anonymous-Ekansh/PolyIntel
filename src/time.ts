import { dayAt, clock, zone, type Feed } from "./model";

// All release/sampling gates are daytime civil times. Refuse DST holes.
export function instant(day: string, hhmm: string, tz = "America/New_York") {
  const wall = Date.parse(day + "T" + hhmm + ":00Z");
  const probe = new Date(wall);
  const local = Date.parse(dayAt(probe, tz) + "T" + clock(probe, tz) + ":00Z");
  let t = new Date(wall + (wall - local));
  if (dayAt(t, tz) !== day || clock(t, tz) !== hhmm) {
    const second = Date.parse(dayAt(t, tz) + "T" + clock(t, tz) + ":00Z");
    t = new Date(+t + wall - second);
    if (dayAt(t, tz) !== day || clock(t, tz) !== hhmm)
      throw Error("Invalid local time");
  }
  return t.toISOString();
}
export function sampleWindow(day: string, f: Feed) {
  // Coin Metrics labels each daily PriceUSD at 00:00 UTC on that day. That is
  // the observation instant; publication is held until the next UTC midnight.
  if(f==="crypto"){
   const fix=day+"T00:00:00.000Z"
   return {from:fix,to:fix,short:false}
  }
  if(f==="india")return {from:instant(day,"15:00",zone(f)),to:instant(day,"16:00",zone(f)),short:false}
  const short =
    f !== "fx" &&
    (/-12-(23|24|31)$|-07-0[13]$/.test(day) ||
      (/-11-2\d$/.test(day) && new Date(day).getUTCDay() === 5));
  const [from, to] =
    f === "fx" ? ["14:00", "14:25"] : [short ? "11:00" : "15:20", "15:40"];
  return {
    from: instant(day, from, zone(f)),
    to: instant(day, to, zone(f)),
    short,
  };
}
export function embargo(f: Feed) {
  return f==="crypto"?"01:00":f==="india"?"06:00":f === "fx" ? "16:45" : "18:30";
}
