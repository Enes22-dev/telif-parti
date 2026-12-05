import {headers} from 'next/headers';
import {SiteAnchor} from "./site-link";
import type {Workspace} from "@cem/core/workspace";
import FooterSocial from "./footer-social";
import {getSocialPosts} from "../lib/social-content";
import Image from "next/image";
import FooterContact from "./footer-contact";
import SocialFeed from "./social-feed";
import Link from "./site-link";
import type { ReactNode } from "react";
import type { SiteContent } from "@cem/core";
import { Navigation } from "./navigation";

export async function Shell({content,children}: {content:SiteContent&{workspace?:Workspace},children:ReactNode}) {
  const {ui}=content;
  const labels=new Map(content.navigation.flatMap(item=>item.children??(item.href?[{label:item.label,href:item.href}]:[])).map(item=>[item.href,item.label]));
  return <>
    <SiteAnchor className="skip-link" href="#main">{ui.skip}</SiteAnchor>
    <div className="site-frame"><div className="brand-ribbon"><span>{content.pages["parti-hakkinda"].title}</span><span>{ui.brandMotto}</span></div>
      <header className="site-header"><Link className="wordmark header-logo" href="/" aria-label={`${content.brand} — ${ui.home}`}><Image src="/images/deneme-logo.webp" alt={content.brand} width={256} height={256} unoptimized priority/></Link><Navigation branchVisibility={content.features} items={content.navigation} searchLabel={ui.search}/></header>
      <div className="body-grid"><main id="main" tabIndex={-1}>{children}</main><aside className="social-rail" aria-label={ui.social}>
        <SocialFeed posts={await getSocialPosts(content.preview)} preview={content.preview} ui={ui}/>
      </aside></div>
      <footer className="site-footer-area"><FooterContact ui={ui} turnstileKey={process.env.CEM_TURNSTILE_ENABLED==='true'?process.env.CEM_TURNSTILE_SITE_KEY:undefined} nonce={(await headers()).get('x-nonce')??undefined}/><div className="site-footer"><FooterSocial accounts={content.workspace?.settings.social}/><div><SiteAnchor href="/documents/deneme-parti-kvkk.pdf" target="_blank" rel="noopener noreferrer">KVKK</SiteAnchor><Link href="/parti-hakkinda">{labels.get("/parti-hakkinda")??content.pages["parti-hakkinda"].title}</Link>{content.features.documents&&<Link href="/belgeler">{ui.documents}</Link>}<Link href="/katilin">{ui.joinLink}</Link><Link href="/iletisim">{labels.get("/iletisim")??content.pages.iletisim.title}</Link></div></div></footer>
    </div>
  </>;
}
