import {StoryCard} from "../components/workspace-content";
import HomeAbout from "../components/home-about";
import Link from "../components/site-link";
import HeroBanner from "../components/hero-banner";
import { getContent } from "../lib/content";
import { Card, EmptyState } from "../components/content-ui";
import ManagedBlocks from "../components/managed-blocks";
export default async function Home() {
  const content=await getContent(); const {ui}=content;
  return <><HeroBanner ui={ui} preview={content.preview} mediaId={content.heroMediaId} banners={content.banners}/>
    <section className="home-section home-news"><div className="section-heading"><h2>{ui.highlights}</h2><Link href="/deneme-haber">{ui.allCemNews??"Tüm Deneme Haberleri"} <span aria-hidden="true">→</span></Link></div>{(content.entries.length||content.workspace?.stories.length) ? <div className="cards-grid">{[...content.entries.filter(e=>e.kind==="haber"||e.kind==="gundem").map(e=>({at:e.publishedAt,node:<Card key={e.slug} entry={e}/>})),...(content.workspace?.stories??[]).filter(s=>s.kind!=="faaliyet").map(s=>({at:s.date,node:<StoryCard key={s.id} story={s}/>}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,6).map(r=>r.node)}</div>:<EmptyState title={ui.noEntries}/>}</section>
    <HomeAbout ui={ui} photo={content.workspace?.home.join}/>
    <section className="home-slogan" aria-label={ui.homeSloganImage}><picture className="home-slogan-picture"><source media="(max-width:780px)" srcSet={content.workspace?.home.slogan.mobile??"/images/slogan-hd-mobile.webp"} type="image/webp"/><img src={content.workspace?.home.slogan.desktop??"/images/slogan-hd.webp"} alt={ui.homeSloganAlt} width="1338" height="514" loading="lazy" decoding="async"/></picture>{(!content.workspace?.home.slogan.desktop||content.workspace.home.slogan.desktop.includes("slogan-hd"))&&<blockquote className="mobile-slogan-copy">“Şayet bir gün çaresiz kalırsanız, bir kurtarıcı beklemeyin. <strong>Kurtarıcı kendiniz olun!</strong>”<cite>Mustafa Kemal Atatürk</cite></blockquote>}</section>
    {content.managedBlocks.anasayfa&&<section className="home-section"><ManagedBlocks blocks={content.managedBlocks.anasayfa}/></section>}
  </>;
}

