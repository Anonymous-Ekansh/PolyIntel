"use client"
import {BookOpen,CalendarDays,ChartNoAxesCombined,BriefcaseBusiness,ScanSearch} from "lucide-react"
import type {ReactNode} from "react"
export const tabs=["Briefing","Events","Markets","Portfolio"] as const
export type Tab=typeof tabs[number]
const icons=[BookOpen,CalendarDays,ChartNoAxesCombined,BriefcaseBusiness]
export function Navigation({tab,go,children}:{tab?:Tab,go?:(tab:Tab)=>void,children:ReactNode}){
 function select(view:Tab){
  if(go)go(view)
  else window.location.assign("/?view="+view)
 }
 return <header><div className="bar wrap">
   <button className="brand" onClick={()=>window.location.assign("/investigate")}><svg width="30" height="32" viewBox="0 0 30 32" fill="currentColor" aria-hidden><path d="M1 12 8 8v19l-7 4zM11 6l7-4v19l-7 4zM21 2h1a8 8 0 0 1 0 16h-1z"/></svg>PolyIntel</button>
   <nav aria-label="Primary">
   <button aria-current={!tab?"page":undefined} onClick={()=>window.location.assign("/investigate")}><ScanSearch size={17}/>Forensics</button>
   {tabs.map((t,i)=>{const Icon=icons[i];return <button key={t} aria-current={tab===t?"page":undefined} onClick={()=>select(t)}><Icon size={16}/>{t}</button>})}
   </nav>
   <div className="utility">{children}</div>
 </div></header>
}
