import {z} from "zod"
import {fields,funds,fundURL,iso,dayAt,zone,type Batch,type Row} from "../src/model"
import {closed,prev} from "../src/analysis"
import {download,hash,wait} from "./sources"

export const cryptoURL="https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc,eth&metrics=PriceUSD&frequency=1d&start_time=2022-01-01&page_size=10000"
const value=z.string().regex(/^\d+(\.\d+)?$/).refine(v=>Number.isFinite(+v)&&+v>0)
function insert(map:Map<string,string>,date:string,v:string){
 if(map.has(date)&&map.get(date)!==v)throw Error("Conflicting prices on "+date)
 map.set(z.iso.date().parse(date),value.parse(v))
}
export function nav(body:string,s: keyof typeof funds,now:Date){
 const fund=funds[s]
 const parsed=z.object({meta:z.object({scheme_code:z.literal(fund.id),isin_growth:z.literal(fund.isin),scheme_name:z.string().regex(/Direct Plan - Growth$/)}),data:z.array(z.object({date:z.string(),nav:z.string()})).min(1)}).parse(JSON.parse(body))
 const map=new Map<string,string>()
 const today=dayAt(now,zone("india"))
 for(const row of parsed.data){
  const date=z.iso.date().parse(row.date.split("-").reverse().join("-"))
  if(date<"2022-01-01"||date==="2024-03-31")continue // Sunday fiscal-year valuation
  if(date>today||closed(date,"india"))throw Error("Unexpected India session "+date)
  insert(map,date,row.nav)
 }
 return map
}
// Each record is the 00:00 UTC PriceUSD observation on `time`. The row keeps
// that UTC date; analysis.ts holds it until the following UTC midnight.
export function coinPrices(body:string,now:Date){
 const parsed=z.object({next_page_url:z.null().optional(),data:z.array(z.object({asset:z.enum(["btc","eth"]),time:z.string().regex(/^\d{4}-\d\d-\d\dT00:00:00(\.0+)?Z$/),PriceUSD:z.string()}))}).parse(JSON.parse(body))
 const maps={btc:new Map<string,string>(),eth:new Map<string,string>()}
 for(const row of parsed.data){
   const day=row.time.slice(0,10)
   // Do not ingest a fix from the current UTC day before its publication time.
   if(day>=iso(now))continue
   insert(maps[row.asset],day,row.PriceUSD)
 }
 return [maps.btc,maps.eth]
}
// Funds can publish their latest NAV at different times. Keep every complete
// aligned session up to the earliest trailing date and reject internal holes.
export function align(f:"crypto"|"india",maps:Map<string,string>[],prior?:Batch):Row[]{
 const first=f==="crypto"?"2022-01-01":"2022-01-03"
 const last=maps.map(m=>[...m.keys()].sort().at(-1)??"").sort()[0]
 const union=[...new Set(maps.flatMap(m=>[...m.keys()].filter(day=>day<=last)))].sort()
 const days=[...maps[0].keys()].filter(day=>day<=last).sort()
 if(days.length<2||days[0]!==first||union.length!==days.length)throw Error("Incomplete "+f+" coverage")
 const rows=days.map((day):Row=>{
   const values=maps.map(m=>m.get(day))
   if(values.some(v=>v===undefined))throw Error("Incomplete asset row on "+day)
   return [day,...(values as string[])]
 })
 for(let i=1;i<rows.length;i++)if(rows[i-1][0]!==prev(rows[i][0],f))throw Error("Unexpected session gap before "+rows[i][0])
 const kept=new Set(days)
 if(prior?.rows.some(([day])=>!kept.has(day)))throw Error("Previously published observation missing")
 return rows
}
export async function assets(f:"india"|"crypto",prior?:Batch):Promise<Batch>{
 const bodies:string[]=[]
 const url=f==="crypto"?cryptoURL:"https://www.mfapi.in/"
 if(f==="crypto")bodies.push(await download(url))
 else for(const key of fields.india){
  bodies.push(await download(fundURL(funds[key].id))); await wait(500)
 }
 const now=new Date()
 const maps=f==="crypto"?coinPrices(bodies[0],now):fields.india.map((s,i)=>nav(bodies[i],s,now))
 const rows=align(f,maps,prior)
 if(rows.length<1000)throw Error("Truncated history")
 return {key:f,url,rows,events:[],seen:now.toISOString(),hash:hash(bodies.join("\n"))}
}
