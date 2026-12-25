"use client"
import {useState} from "react"
import {ArrowUpRight,ArrowRight,Clock3,Newspaper} from "lucide-react"
import {dayAt,funds,fundURL,feedOf,names,series,zone,type News,type Series} from "../src/model"
import {evidence,compare,relationship,type Finding,type Pair} from "../src/forensics"
import {clockAt,date,delta,level} from "./format"
import type {Projection} from "../src/replay"

export function source(data:Projection,k:Series,d:string){
 if(k in funds)return fundURL(funds[k as keyof typeof funds].id)
 const f=feedOf(k)
 return data.sources[f+"-"+d.slice(0,4)]??data.sources[f]
}
export const publisher=(k:Series)=> k in funds?funds[k as keyof typeof funds].name+" · MFapi":feedOf(k)==="crypto"?"Coin Metrics Community":feedOf(k)==="fx"?"ECB statistics":"US Treasury"
const eventZone=(e:News)=>e.type==="India"?"Asia/Kolkata":e.type==="Crypto"?"UTC":"America/New_York"
const eventDay=(e:News)=>e.time?dayAt(new Date(e.time),eventZone(e)):e.date
type Jump=(s:Series,day:string,event?:News)=>string
type Figures=ReturnType<typeof compare>
function Scatter({result,s,b}: {result:Figures,s:Series,b:Series}){
 const [hover,set]=useState<Pair|null>(null)
 const {recent,current}=result
 const all=current?[...recent.rows,current]:recent.rows
 const limitX=Math.max(...all.map(p=>Math.abs(p.x)),.01)*1.1
 const limitY=Math.max(...all.map(p=>Math.abs(p.y)),.01)*1.1
 const x=(v:number)=>210+v*174/limitX,y=(v:number)=>104-v*85/limitY
 const fit=recent.fit
 const point=hover??current
 return <div className="scatter">
 <svg viewBox="0 0 420 208" role="img" aria-label={"Horizontal "+names[b]+", vertical "+names[s]+". Historical sample and focal move."} onMouseLeave={()=>set(null)}>
 <path d="M36 104 H384 M210 19 V189" stroke="#c5cadb" strokeDasharray="4 4"/>
 <g textAnchor="middle" fontSize="11" fill="#636e85">
 <text x="34" y="97">{delta(b,-limitX)}</text><text x="386" y="97">{delta(b,limitX)}</text>
 <text x="210" y="12">{delta(s,limitY)}</text><text x="210" y="204">{delta(s,-limitY)}</text></g>
 {fit&&<line x1={x(-limitX)} x2={x(limitX)} y1={y(fit.intercept-fit.beta*limitX)} y2={y(fit.intercept+fit.beta*limitX)} stroke="#74adaf" strokeWidth="1.5"/>}
 {all.map(p=><circle key={p.day} cx={x(p.x)} cy={y(p.y)} r={p===current?6:p===hover?5:3.5} fill={p===current?"#bd640e":"#006c70"} opacity={p===current||p===hover?1:.5} onPointerEnter={()=>set(p)} stroke="white"/>)}
 </svg>
 <small>{point?date(point.day,true)+" · "+names[b]+" "+delta(b,point.x)+" · "+names[s]+" "+delta(s,point.y):"No matched focal pair"}</small>
 </div>
}

export function Comparison({s,b,choose,result,jump}: {s:Series,b:Series,choose:(s:Series)=>void,result:Figures,jump:Jump}){
 const {recent,previous,residual,current}=result
 return <>
 <div className="row subhead"><h3>Compare daily changes with</h3>
 <select value={b} aria-label="Comparison instrument" onChange={e=>choose(e.target.value as Series)}>
 {series.filter(k=>k!==s).map(k=><option key={k} value={k}>{names[k]}</option>)}
 </select></div>
 <p>{relationship(s,b)}</p>
 <div className="pairGrid">
 <Scatter key={s+b} result={result} s={s} b={b}/>
 <div className="fits">
 {[recent,previous].map((w,i)=><div key={i}>
 <small>{i?"Previous":"Recent"} 60 common dates</small>
 <strong>{w.fit?"r = "+w.fit.r.toFixed(2):"Unavailable"}</strong>
 <small>{w.rows.length} pairs · {w.excluded} excluded</small>
 </div>)}</div></div>
 <p>{current&&residual!==null?<>The selected move (amber) was <b>{delta(s,residual)}</b> away from the fitted line, after accounting for the peer’s change of {delta(b,current.x)}.</>:!current?"The selected dates do not form a complete pair. No deviation is estimated.":"At least 40 matched changes with variation in both instruments are required."} This relationship is descriptive and cannot identify a cause.</p>
 <details><summary>Method and matched observations</summary><p>Pearson correlation and an ordinary least squares line with intercept use changes with identical start and end session dates. The focal observation is excluded from both fits. Each sample spans 60 non-overlapping common end dates. Missing or mismatched intervals are dropped.</p>
 <div className="scroll compact"><table><thead><tr><th>Interval</th><th>{names[b]} (x)</th><th>{names[s]} (y)</th></tr></thead>
 <tbody>{[...recent.rows,...previous.rows].map(r=><tr key={r.day}><td><a href={jump(s,r.day)}>{date(r.from)} – {date(r.day,true)}</a></td><td>{delta(b,r.x)}</td><td>{delta(s,r.y)}</td></tr>)}</tbody></table></div></details>
 </>
}

export function Timeline({move,trail,view,jump}:{move:Finding;trail:ReturnType<typeof evidence>;view:Projection;jump:Jump}){
 const k=move.key
 const tz=zone(feedOf(k))
 const records=trail.entries.map(({event,timing})=>({
  sort:event.time?new Date(event.time).toISOString():event.date,
  node:<div key={event.id} className="moment">
   <Newspaper size={16}/>
   <div><small>{date(eventDay(event),true)} · {event.time?clockAt(event.time,eventZone(event)):"Date only"} · <b className={timing==="Inside interval"?"within":"outside"}>{timing}</b></small>
   <a href={jump(k,event.time?eventDay(event):view.day,event)}>{event.title} <ArrowRight size={14}/></a>
   <a className="secondary" href={event.url} target="_blank" rel="noreferrer">{event.publisher} <ArrowUpRight size={13}/></a></div>
  </div>
 }))
 const stamps=[move.from,move.to].map((p,i)=>{
  const sample=i===0?trail.start:trail.end
  const fromDay=dayAt(new Date(sample.from),tz)
  const prefix=fromDay!==p.day?date(fromDay,true)+" ":""
  const span=sample.from===sample.to
   ? prefix+clockAt(sample.from,tz)
   : prefix+clockAt(sample.from,tz)+" – "+clockAt(sample.to,tz)
  const link=source(view,k,p.day)
  return {sort:sample.from,node:<div className="moment" key={p.day}>
    <Clock3 size={16}/><div>
     <small>{date(p.day,true)} · {span} · {feedOf(k)==="crypto"?"Scheduled fix":"Estimated sample"}</small>
     <b>{i?"End":"Start"} observation · {level(k,p.value)}</b>
     {link?<a className="secondary" href={link} target="_blank" rel="noreferrer">{publisher(k)} · {k} <ArrowUpRight size={13}/></a>:<small>{publisher(k)} · {k}</small>}
    </div>
  </div>}
 })
 return <>
  <p>{trail.entries.some(({timing})=>timing==="Inside interval")?"A release inside the sampling interval is a candidate for review. Daily observations cannot isolate its effect.":"No verified release falls clearly inside this interval in the available catalog. The move remains unexplained."}</p>
  <div className="timeline">{[...records,...stamps].sort((a,b)=>a.sort.localeCompare(b.sort)).map(r=>r.node)}</div>
  <small>Sampling windows are estimates in each market’s local clock. Nearby releases include one calendar day either side, up to the replay cursor. Publication time does not prove that an observation contains the release.</small>
 </>
}
export function Similar({move,prior,jump,view}:{move:Finding;prior:Finding[],jump:Jump,view:Projection}){
 return <>
 <p>Earlier {names[move.key]} changes closest in size and direction. Release counts use the same timing test. Similar size alone says nothing about the cause.</p>
 {prior.map(m=>{
 const inside=evidence(m,view.events).entries.filter(e=>e.timing==="Inside interval")
 return <a className="similarRow" href={jump(move.key,m.to.day)} key={m.to.day}>
 <span>{date(m.to.day,true)}<small>{inside.length?inside.length+" releases inside":"No release inside"}</small></span>
 <span>{delta(m.key,m.change)}</span><ArrowRight size={15}/></a>})}
 {!prior.length&&<p>No earlier changes with the same sign.</p>}
 </>
}
