"use client";
import { useEffect,useState } from "react";
import Link from "./site-link";
import Image from "next/image";
import type { Entry } from "@cem/core";
export default function ProvinceNews({entries,provinceSlug,ui}:{entries:Entry[];provinceSlug:string;ui:Record<string,string>}){
  const slides=entries.slice(0,4),[index,setIndex]=useState(0),[paused,setPaused]=useState(false),[hovered,setHovered]=useState(false),[focused,setFocused]=useState(false);
  useEffect(()=>{if(paused||hovered||focused||slides.length<2)return;const motion=window.matchMedia("(prefers-reduced-motion: reduce)");const timer=window.setInterval(()=>{if(!motion.matches&&document.visibilityState==="visible")setIndex(current=>(current+1)%slides.length);},6000);return()=>window.clearInterval(timer);},[paused,hovered,focused,slides.length]);
  const position=slides.length?index%slides.length:0,entry=slides[position];if(!entry)return null;
  return <section className="province-news-slider" aria-label={ui.provinceNews} onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
    <Link href={`/teskilatlar/${provinceSlug}/haberler/${entry.slug}`}><Image unoptimized={!!entry.mediaId} src={entry.mediaId?`/medya/${entry.mediaId}`:`/illustrations/${entry.image}.svg`} alt="" width={960} height={600}/><span className="eyebrow">{entry.category}</span><h2>{entry.title}</h2><p>{entry.summary}</p></Link>
    {slides.length>1&&<div className="block-tools"><button type="button" onClick={()=>setIndex((position+slides.length-1)%slides.length)}>{ui.previousNews}</button><span>{position+1} / {slides.length}</span><button type="button" onClick={()=>setIndex((position+1)%slides.length)}>{ui.nextNews}</button><button type="button" aria-pressed={paused} onClick={()=>setPaused(current=>!current)}>{paused?ui.resume:ui.pause}</button></div>}
  </section>;
}
