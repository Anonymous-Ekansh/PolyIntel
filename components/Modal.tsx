"use client"
import {useRef,useEffect,type ReactNode} from 'react'
import {X} from 'lucide-react'
export default function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close()},[])
 return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="inner"><div className="row modalHead"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X size={18}/></button></div>{children}</div>
 </dialog>
}
