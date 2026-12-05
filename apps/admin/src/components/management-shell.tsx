"use client";
import {Suspense,type ReactNode} from "react";
import {usePathname} from "next/navigation";
import PanelNavigation from "./panel-navigation";
import LogoutButton from "./logout-button";

export default function ManagementShell({children}:{children:ReactNode}){
  const pathname=usePathname();
  // PanelStart owns its navigation; legacy sections retain their existing shell.
  if(pathname==="/yonetim"||pathname==="/yonetim/panel")return children;
  return <div className="workspace management-workspace"><a className="panel-skip" href="#panel-content">İçeriğe geç</a><aside className="workspace-sidebar"><div className="workspace-brand">(Telif)-Parti<small>YÖNETİM PANELİ</small></div><Suspense fallback={<nav><a href="/yonetim">Panel özeti</a></nav>}><PanelNavigation/></Suspense><div className="panel-logout"><LogoutButton/></div></aside><div className="workspace-body" id="panel-content"><header className="workspace-top"><span>İçerik ve site yönetimi</span><span>Doğrulanmış oturum</span></header>{children}</div></div>;
}
