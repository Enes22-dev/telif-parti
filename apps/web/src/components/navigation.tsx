"use client";
import { useEffect, useRef, useState } from "react";
import Link from "./site-link";
import {usePathname} from "next/navigation";
import type { SiteContent } from "@cem/core";

export function Navigation({items, searchLabel,branchVisibility}: {items:SiteContent["navigation"],searchLabel:string;branchVisibility?:{womenBranch:boolean;youthBranch:boolean}}) {
  const pathname=usePathname();
  items=items.map(item=>item.href==="/katilin/uyelik"?{...item,label:"Bize Katılın",href:"/katilin"}:item).map(item=>item.children?.some(child=>child.href==="/deneme-kadro/myk")?{...item,children:[...item.children.filter(child=>!["/deneme-kadro/kadin-kollari","/deneme-kadro/genclik-kollari"].includes(child.href)),...(branchVisibility?.womenBranch?[{label:"Kadın Kolları",href:"/deneme-kadro/kadin-kollari"}]:[]),...(branchVisibility?.youthBranch?[{label:"Gençlik Kolları",href:"/deneme-kadro/genclik-kollari"}]:[])]}:item);
  const [mobileOpen,setMobileOpen]=useState(false);
  const mobileButton=useRef<HTMLButtonElement>(null);
  const [agendaOpen,setAgendaOpen]=useState(false);
  const [open,setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const closeMenus=()=>{setOpen(null);setAgendaOpen(false);setMobileOpen(false);};
  useEffect(() => {
    function outside(event: PointerEvent) { if (!ref.current?.contains(event.target as Node)) {setOpen(null);setAgendaOpen(false);setMobileOpen(false);} }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  return <div className="navigation-shell" ref={ref} onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget))closeMenus();
  }} onKeyDown={event => {
    if (event.key === "Escape") {const button=ref.current?.querySelector<HTMLButtonElement>(`button[data-menu="${open}"]`);if(open!==null){setOpen(null);setAgendaOpen(false);button?.focus();}else if(mobileOpen){setMobileOpen(false);mobileButton.current?.focus();}}
  }}>
    <div className="mobile-header-actions">
      <Link className="mobile-join" href="/katilin" onClick={closeMenus}>Bize Katılın <span aria-hidden="true">→</span></Link>
      <Link href="/arama" className="mobile-search" aria-label={searchLabel} onClick={closeMenus}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.7"/><path d="m15 15 6 6" stroke="currentColor" strokeWidth="1.7"/></svg></Link>
      <button ref={mobileButton} className="mobile-menu-toggle" type="button" aria-expanded={mobileOpen} aria-controls="site-main-navigation" aria-label={mobileOpen?"Menüyü kapat":"Menüyü aç"} onClick={()=>{setMobileOpen(!mobileOpen);setOpen(null);setAgendaOpen(false);}}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">{mobileOpen?<path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="1.8"/>:<path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="1.8"/>}</svg></button>
    </div>
    <nav id="site-main-navigation" aria-label="Ana menü" className="navigation" data-mobile-open={mobileOpen}>
    {items.map((item,index) => item.children ? <div className="nav-dropdown" key={item.label}>
      <button className="nav-trigger" data-active={item.children.some(child=>pathname===child.href||pathname.startsWith(child.href+"/"))} data-menu={index} aria-expanded={open===index} aria-controls={`nav-${index}`} onClick={()=>setOpen(open===index?null:index)}>{item.label} <span aria-hidden="true">⌄</span></button>
      {open===index && <div id={`nav-${index}`} className="dropdown-panel">{item.children.map(child=>child.href==="/gundem"?<div className="agenda-submenu" key={child.href}><button type="button" className="agenda-trigger" aria-expanded={agendaOpen} aria-controls="agenda-submenu" onClick={()=>setAgendaOpen(!agendaOpen)}>{child.label}<span aria-hidden="true">›</span></button>{agendaOpen&&<div id="agenda-submenu" className="agenda-panel">{[["Gündem","/gundem"],["Foto Galeri","/foto-galeri"],["Video Galeri","/video-galeri"]].map(([label,href])=><Link key={href} href={href} onClick={closeMenus}>{label}<span aria-hidden="true">↗</span></Link>)}</div>}</div>:<Link key={child.href} href={child.href} target={child.href.startsWith("/workspace-files/")?"_blank":undefined} rel={child.href.startsWith("/workspace-files/")?"noopener noreferrer":undefined} onClick={closeMenus}>{child.label}<span aria-hidden="true">↗</span></Link>)}</div>}
    </div> : <Link className={item.href==="/katilin"?"nav-membership":undefined} key={item.label} href={item.href!} aria-current={pathname===item.href?"page":undefined} onClick={closeMenus}>{item.label}{item.href==="/katilin"&&<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}</Link>)}
    <Link href="/arama" className="search-link" aria-label={searchLabel}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.5"/><path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.5"/></svg></Link>
  </nav></div>;
}
