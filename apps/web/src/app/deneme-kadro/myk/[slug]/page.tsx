import {SiteAnchor} from "../../../../components/site-link";
import {notFound} from "next/navigation";
import Link from "../../../../components/site-link";
import {getContent} from "@/lib/content";
import {DevicePicture,PartyLogoPlaceholder} from "@/components/workspace-content";
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const m=(await getContent()).workspace?.members.find(m=>m.id===slug&&m.active&&m.showBio&&m.bio?.trim());if(!m)notFound();return <article className="page-content member-detail"><Link href="/deneme-kadro/myk">← MYK Kadrosu</Link><div className="member-detail-grid"><div><span className="eyebrow">{m.label}</span><h1>{m.name}</h1><h2>{m.role}</h2><p className="member-biography">{m.bio}</p>{(m.email||m.phone)&&<section><h2>İletişim</h2>{m.email&&<p><SiteAnchor href={"mailto:"+m.email}>{m.email}</SiteAnchor></p>}{m.phone&&<p><SiteAnchor href={"tel:"+m.phone}>{m.phone}</SiteAnchor></p>}</section>}</div><aside>{m.photo?<DevicePicture photo={m.photo} alt={m.name}/>:<PartyLogoPlaceholder/>}</aside></div></article>;}
