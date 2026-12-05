"use client";
import {SiteAnchor} from "./site-link";


import { useState } from "react";
import Link from "./site-link";
import {geographicDistricts} from "@cem/core/district-directory";
import { provinces } from "@cem/core";
import type { z } from "zod";
import type { provinceDirectorySchema } from "@cem/core/organisation";

import geometry from "../data/province-paths.json";

type Directory = z.infer<typeof provinceDirectorySchema>;
export default function ProvinceDirectory({ directory, codes, ui, search }: {
  directory: Directory; codes: string[]; preview: boolean;
  ui: Record<string, string>; search: React.ReactNode;
}) {
  const [quickProvince,setQuickProvince]=useState(""),[quickDistrict,setQuickDistrict]=useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const visible = new Set(codes);
  function state(code: string) {
    const row = directory.find(item => item.code === code);
    return { status: row?.active === true ? "active" : row?.active === false ? "inactive" : "unknown", ready: row?.active === true && row.siteReady } as const;
  }
  function destination(code: string) {
    const province = provinces.find(item => item.code === code)!;
    return state(code).ready ? `https://${province.slug}.denemeparti.example` : `/teskilatlar/${province.slug}`;
  }
  const quickProvinceInfo=provinces.find(p=>p.code===quickProvince),quickDistricts=quickProvinceInfo?geographicDistricts(quickProvinceInfo.code):[],validDistrict=quickDistricts.find(d=>d.slug===quickDistrict),quickBase=quickProvinceInfo?destination(quickProvinceInfo.code):null;
  const quickHref=quickBase?(validDistrict?(quickBase.startsWith("https:")?quickBase+"/teskilatlar/"+quickProvinceInfo!.slug+"/"+validDistrict.slug:quickBase+"/"+validDistrict.slug):quickBase):null;
  const focused = provinces.find(item => item.code === selected);
  return <div className="organization-grid province-directory">
    <section>{search}{codes.length === 0 && <p>{ui.noResults}</p>}<ul className="province-list">{provinces.filter(item => visible.has(item.code)).map(province => {
      const current = state(province.code), href = destination(province.code);
      const inside = <><span className="province-code">{province.code}</span><strong>{province.name.toLocaleUpperCase("tr-TR")}</strong><small>{ui[current.status]}</small>{href && <span aria-hidden="true">›</span>}</>;
      const events = { onMouseEnter: () => setSelected(province.code), onMouseLeave: () => setSelected(null), onFocus: () => setSelected(province.code), onBlur: () => setSelected(null) };
      return <li key={province.code} data-code={province.code} data-status={current.status} data-highlighted={selected === province.code}>{href ? href.startsWith("/") ? <Link href={href} {...events}>{inside}</Link> : <SiteAnchor href={href} {...events}>{inside}</SiteAnchor> : <div {...events}>{inside}</div>}</li>;
    })}</ul></section>
    <section id="turkiye-haritasi" className="province-map" aria-label={ui.provinceMap}>
      <div className="province-map-toolbar"><div><span className="eyebrow">{ui.geography}</span><h2>{ui.provinceMap}</h2></div><div className="organization-quick-nav" aria-label="Başkanlığa hızlı ulaşım"><label htmlFor="quick-province">İl seçiniz<select id="quick-province" value={quickProvince} onChange={event=>{setQuickProvince(event.target.value);setQuickDistrict("");}}><option value="">İl seçiniz</option>{[...provinces].sort((a,b)=>a.name.localeCompare(b.name,"tr")).map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label htmlFor="quick-district">İlçe seçiniz<select id="quick-district" value={quickDistrict} disabled={!quickProvinceInfo} onChange={event=>setQuickDistrict(event.target.value)}><option value="">İl başkanlığı / İlçe seçiniz</option>{[...quickDistricts].sort((a,b)=>a.name.localeCompare(b.name,"tr")).map(d=><option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label>{quickHref?<SiteAnchor className="quick-go" href={quickHref}>Hızlı Git <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></SiteAnchor>:<button type="button" className="quick-go" disabled>Hızlı Git <span aria-hidden="true">→</span></button>}{quickProvinceInfo&&!quickBase&&<small>Bu il başkanlığı henüz yayında değil.</small>}</div></div>
      <p className="map-selection" aria-live="polite">{focused ? `${focused.code} · ${focused.name} · ${ui[state(focused.code).status]}` : ui.mapSelect}</p>
      <svg className="cem-boundary-map" viewBox={geometry.viewBox} role="group" aria-label={ui.provinceMap}>
        {geometry.paths.map(item => {
          const province = provinces.find(value => value.code === item.code)!, current = state(item.code), href = visible.has(item.code) ? destination(item.code) : null;
          const label = `${province.code} · ${province.name} · ${ui[current.status]}`;
          const shape = <path d={item.d} fillRule="evenodd" vectorEffect="non-scaling-stroke"/>;
          const events = { onMouseEnter: () => setSelected(item.code), onMouseLeave: () => setSelected(null), onFocus: () => setSelected(item.code), onBlur: () => setSelected(null) };
          return href ? <SiteAnchor key={item.code} href={href} aria-label={label} data-code={item.code} data-status={current.status} data-highlighted={selected === item.code} {...events}><title>{label}</title>{shape}</SiteAnchor> : <g key={item.code} aria-label={label} data-code={item.code} data-status={current.status} data-filtered={!visible.has(item.code)} data-highlighted={selected === item.code} {...events}><title>{label}</title>{shape}</g>;
        })}
      </svg>
      <ul className="map-legend">{(["active", "inactive", "unknown"] as const).map(status => <li key={status}><span data-status={status} aria-hidden="true"/>{ui[status]}</li>)}</ul>
      <p className="subtle">{ui.provinceNotice}</p>
    </section>
  </div>;
}

