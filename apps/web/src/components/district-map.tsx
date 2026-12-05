"use client";
import {SiteAnchor} from "./site-link";

import { useState } from "react";
import type { DistrictMap } from "@cem/core/district-map";
import type { Organisation } from "@cem/core/organisation";
import { effectiveActive, provinces } from "@cem/core";

export default function DistrictMapView({map,active,districts,ui}:{map:DistrictMap;active:boolean|null;districts:Pick<Organisation["districts"][number],"slug"|"name"|"active">[];ui:Record<string,string>}){
  const [selected,setSelected]=useState<string|null>(null);
  const province=provinces.find(item=>item.code===map.provinceCode);
  if(!province)return null;
  const details=map.paths.find(item=>item.slug===selected);
  function status(slug:string){const district=districts.find(item=>item.slug===slug),value=district?effectiveActive(active,district.active):null;return value===true?"active":value===false?"inactive":"unknown";}
  return <section className="province-map district-map" aria-label={ui.districtMap}>
    <h3>{ui.districtMap}</h3><p className="map-selection" aria-live="polite">{details?`${details.name} · ${ui[status(details.slug)]}`:ui.districtMapSelect}</p>
    <svg role="group" aria-label={ui.districtMap} viewBox={map.viewBox}>{map.paths.map(item=>{
      const current=status(item.slug),label=`${item.name} · ${ui[current]}`,shape=<path d={item.d} fillRule="evenodd" vectorEffect="non-scaling-stroke"/>;
      const events={onMouseEnter:()=>setSelected(item.slug),onMouseLeave:()=>setSelected(null),onFocus:()=>setSelected(item.slug),onBlur:()=>setSelected(null)};
      return current==="active"?<SiteAnchor key={item.slug} href={`/teskilatlar/${province.slug}/${item.slug}`} data-status={current} data-highlighted={selected===item.slug} aria-label={label} {...events}><title>{label}</title>{shape}</SiteAnchor>:<g key={item.slug} data-status={current} data-highlighted={selected===item.slug} {...events}><title>{label}</title>{shape}</g>;
    })}</svg>
    <ul className="map-legend">{(["active","inactive","unknown"] as const).map(value=><li key={value}><span data-status={value} aria-hidden="true"/>{ui[value]}</li>)}</ul>
    {map.source.visibleAttributionRequired && <p className="map-attribution">{map.source.attribution} · <SiteAnchor href={map.source.sourceUrl} target="_blank" rel="noopener noreferrer">{ui.mapSource}</SiteAnchor> · <SiteAnchor href={map.source.licenseUrl} target="_blank" rel="noopener noreferrer">{ui.mapLicense}</SiteAnchor></p>}
  </section>;
}
