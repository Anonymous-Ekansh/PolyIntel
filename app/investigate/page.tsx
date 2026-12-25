import {cursor,replay} from "../../src/replay"
import {series} from "../../src/model"
import Workspace from "../../components/Workspace"
import "./workspace.css"

export const dynamic="force-dynamic"
export const metadata={title:"Market forensics · PolyIntel"}
export default async function Investigate({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const q=await searchParams
 const get=(key:string)=>typeof q[key]==="string"?q[key]:undefined
 const day=get("day"), strict=get("mode")==="captured"
 let at:Date
 try{at=cursor(day,get("time"))}catch{
   return <main className="wrap"><h1>Invalid replay time</h1><p>Choose a date from 3 January 2022 and a valid New York clock time.</p><a href="/investigate">Back to today</a></main>
 }
 const data=replay(at,strict,!day&&!strict)
 if(!data)return <main className="wrap"><h1>No capture at this time</h1><p>PolyIntel has no saved publication at or before {at.toUTCString()}. A reconstruction uses the current archive and can include revisions.</p>
 <a href={"/investigate?"+new URLSearchParams({day:day||"",time:get("time")||"19:00"})}>Use reconstruction</a> · <a href="/investigate">Back to today</a></main>
 const event=data.view.events.find(e=>e.id===get("event"))
 return <Workspace data={data} initial={series.find(s=>s===get("symbol"))??"BC_10YEAR"} eventId={event?.id} initialPeer={series.find(s=>s===get("peer"))}/>
}
