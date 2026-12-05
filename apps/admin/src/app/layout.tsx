import type { Metadata } from "next";
import "./globals.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"(Telif)-Parti · Yönetim",robots:{index:false,follow:false}};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="tr"><body>{children}</body></html>;}
