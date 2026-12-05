"use client";
import {SiteAnchor} from "./site-link";

import {useEffect,useState} from "react";
import {matchesQuery,provinces} from "@cem/core";
type District={name:string;slug:string};
export default function DistrictSelector({code,districts,published,ui}:{code:string;districts:District[];published:{slug:string;active:boolean|null}[];ui:Record<string,string>}){
 const province=provinces.find(p=>p.code===code),[selected,setSelected]=useState<string|null>(null),[query,setQuery]=useState(""),[compact,setCompact]=useState(false);
 useEffect(()=>{const media=matchMedia("(max-width:600px)"),change=()=>setCompact(media.matches);change();media.addEventListener("change",change);return()=>media.removeEventListener("change",change);},[]);
 if(!province)return null;
 const shown=districts.filter(d=>matchesQuery(d.name,query)),columns=compact?2:3,rowHeight=compact?158:116,rows=Math.ceil(shown.length/columns),width=columns*244+24,height=Math.max(150,rows*rowHeight+24);
 function status(slug:string){const value=published.find(d=>d.slug===slug)?.active;return value===true?"active":value===false?"inactive":"unknown";}
 function href(slug:string){return "/teskilatlar/"+province!.slug+"/"+slug;}
 function events(slug:string){return {onMouseEnter:()=>setSelected(slug),onMouseLeave:()=>setSelected(null),onFocus:()=>setSelected(slug),onBlur:()=>setSelected(null)};}
 function tile(index:number){const x=18+(index%columns)*244,y=18+Math.floor(index/columns)*rowHeight,h=compact?140:98;return {x,y,d:`M${x+20} ${y}H${x+210}Q${x+232} ${y} ${x+232} ${y+20}V${y+h-22}Q${x+232} ${y+h} ${x+210} ${y+h}H${x+20}Q${x} ${y+h} ${x} ${y+h-22}V${y+20}Q${x} ${y} ${x+20} ${y}Z`};}
 const focused=shown.find(d=>d.slug===selected);
 return <div className="district-selection" data-province-code={code}><div className="district-selection-list"><label htmlFor={"district-search-"+code}>{ui.districtSearch}</label><input id={"district-search-"+code} type="search" maxLength={120} value={query} onChange={e=>{setQuery(e.target.value);setSelected(null);}}/>
 <p className="subtle">{shown.length} / {districts.length} · {ui.districts}</p>{!shown.length&&<p>{ui.noResults}</p>}<ul>{shown.map(d=><li key={d.slug}><SiteAnchor href={href(d.slug)} data-district-slug={d.slug} data-status={status(d.slug)} data-highlighted={selected===d.slug} {...events(d.slug)}><span className="district-status-dot" aria-hidden="true"/><span>{d.name}<small>{ui[status(d.slug)]}</small></span><span aria-hidden="true">→</span></SiteAnchor></li>)}</ul></div>
 <section id="ilce-secimi" className="district-schematic" aria-label={ui.districtSelection}><span className="eyebrow">{province.name}</span><h3>{ui.districtSelection}</h3><p className="map-selection" aria-live="polite">{focused?focused.name:ui.districtSelectionHint}</p>
 {!!shown.length&&<svg viewBox={"0 0 "+width+" "+height} role="group" aria-label={ui.districtSelection} data-geographic-boundaries="false">{shown.map((d,i)=>{const t=tile(i);return <SiteAnchor key={d.slug} href={href(d.slug)} tabIndex={0} aria-label={d.name+" · "+ui[status(d.slug)]} data-district-slug={d.slug} data-status={status(d.slug)} data-highlighted={selected===d.slug} {...events(d.slug)}><title>{d.name}</title><path d={t.d}/><text x={t.x+116} y={t.y+(compact?66:53)} textAnchor="middle" dominantBaseline="middle" fontSize={compact?(d.name.length>14?25:29):(d.name.length>14?19:23)}>{d.name}</text><circle cx={t.x+116} cy={t.y+(compact?112:78)} r="4"/></SiteAnchor>;})}</svg>}
 </section></div>;
}
