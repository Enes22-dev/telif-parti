"use client";
import type {Banner} from "@cem/core/banners";
import Link from "./site-link";
import {useEffect,useRef,useState} from "react";

export default function HeroBanner({ui,preview,mediaId,banners}:{ui:Record<string,string>;preview:boolean;mediaId:string|null;banners?:Banner[]}){
 const [active,setActive]=useState(0),[paused,setPaused]=useState(false),[hovered,setHovered]=useState(false),[focused,setFocused]=useState(false),[hidden,setHidden]=useState(false);
 const region=useRef<HTMLElement>(null);
 const slides=banners?banners.filter(b=>b.active).map(b=>({...b,image:b.desktop})):[{title:ui.heroTitle,body:ui.heroBody,label:ui.heroLabel,cta:ui.heroCta,href:"/gundem",image:mediaId?`/medya/${mediaId}`:"/images/hero-deneme.webp",mobile:mediaId?null:"/images/hero-deneme-900.webp"},...(preview?[{title:ui.homeAboutQuestion,body:ui.homeAboutLead,label:ui.aboutLabel,cta:ui.homeAboutCta,href:"/parti-hakkinda",image:"/images/identity/deneme-bayrak.webp",mobile:"/images/identity/deneme-bayrak-mobile.webp"}]:[])];
 const count=slides.length,slide=slides[active]??slides[0];
 useEffect(()=>{const preference=matchMedia("(prefers-reduced-motion: reduce)");const motion=()=>{if(preference.matches)setPaused(true);};const visibility=()=>setHidden(document.hidden);motion();visibility();preference.addEventListener("change",motion);document.addEventListener("visibilitychange",visibility);return()=>{preference.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility);};},[]);
 useEffect(()=>{if(count<2||paused||hovered||focused||hidden)return;const timer=setInterval(()=>setActive(index=>(index+1)%count),4000);return()=>clearInterval(timer);},[count,paused,hovered,focused,hidden]);
 function select(index:number){if(count)setActive((index+count)%count);}
 if(!slide)return null;
 const overlay=!!(slide.label||slide.title||slide.body||slide.cta);
 return <section ref={region} className="hero" data-managed={banners!==undefined} data-slide={active+1} aria-roledescription={ui.heroSlide} aria-label={ui.heroLabel} onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
  <picture className="hero-picture" key={slide.image}>{slide.mobile&&<source media="(max-width:780px)" srcSet={slide.mobile} type="image/webp"/>}<img className="hero-image hero-slide-image" src={slide.image} alt={"name" in slide?slide.name:slide.title} width={banners?1920:1821} height={banners?900:864} fetchPriority={active===0?"high":"auto"} decoding="async"/></picture>
  {overlay&&<><div className="hero-overlay"/><div className="hero-content">{slide.label&&<span className="eyebrow light">{slide.label}</span>}{slide.title&&<h1>{slide.title}</h1>}{slide.body&&<p>{slide.body}</p>}{slide.cta&&<Link href={slide.href} className="button red">{slide.cta}<Arrow/></Link>}</div></>}
  {count>1&&<div className="hero-controls"><button type="button" className="hero-prev" aria-label={ui.heroPrevious} onClick={()=>select(active-1)}><Arrow reverse/></button>{slides.map((item,index)=><button type="button" className="hero-dot" key={index} aria-label={`${ui.heroSlide} ${index+1}`} aria-current={index===active?"true":undefined} onClick={()=>select(index)}><span/></button>)}<button type="button" className="hero-next" aria-label={ui.heroNext} onClick={()=>select(active+1)}><Arrow/></button><button type="button" className="hero-pause" aria-label={paused?ui.resume:ui.pause} aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused?<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m8 5 11 7-11 7z"/></svg>:<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>}</button></div>}
 </section>;
}
function Arrow({reverse=false}:{reverse?:boolean}){return <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={reverse?{transform:"rotate(180deg)"}:undefined}><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;}
