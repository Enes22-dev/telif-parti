import ApplicationForm from "./application-form";
import {SiteAnchor} from "./site-link";
import DistrictSelector from "./district-selector";
import {DevicePicture,RichBody,StoryCard,StoryDetail,StaffGrid,NoOrganisation} from "./workspace-content";
import SiteSearch from "./site-search";
import ParticipationIcon from "./participation-icon";
import OfficeNews from "./office-news";
import {regionalNews,newsLocations} from "../lib/news-locations";
import {geographicDistrict,geographicDistricts} from "@cem/core/district-directory";
import Image from "next/image";
import PressSource from "./press-source";
import {pressSourceFor} from "../lib/editorial";
import ContactOffices from "./contact-offices";
import DocumentsGrid from "./documents-grid";
import {NewsPhoto,NewsDate,newsPhotos} from "./news-media";
import Link from "./site-link";
import { notFound } from "next/navigation";
import { matchesQuery, provinces, safeMailto, type Entry } from "@cem/core";
import { getContent,getPublicPage,getPublishedEntry,PublicArchiveError } from "../lib/content";
import {publicListSchema,publicListHref} from "@cem/core/public-content";
import { Card, EmptyState, PageHeading, SearchForm } from "./content-ui";
import ManagedBlocks from "./managed-blocks";
import { getPublishedOrganisation,getProvinceDirectory,getProvinceNews } from "../lib/organisation";
import ProvinceLayout from "./province-layout";
import ProvinceDirectory from "./province-directory";
import { headers } from "next/headers";
import { emptyOffice,type Organisation } from "@cem/core/organisation";

function emphasizeMotto(text:string){return text.split(/(Sen Ben Yok,\s*BİZ VARIZ!?)/gi).map((part,index)=>/^Sen Ben Yok,/i.test(part)?<strong className="party-motto" key={index}>{part}</strong>:part);}

export type Query = Record<string, string | string[] | undefined>;
function searchValue(query:Query,key="q") { const value=query[key]; return typeof value==="string" ? value : ""; }

export async function ContentPage({name,query={}}:{name:string,query?:Query}) {
  const content=await getContent(); const {ui}=content; const page=content.pages[name];
  const blocks=content.managedBlocks[name];
  if (!page) notFound();
  const q=searchValue(query).trim(); const tooLong=q.length>120;
  const pageKinds:Record<string,Entry["kind"]>={haberler:"haber",gundem:"gundem",politikalar:"politika",myk:"kisi"};
  const kind=pageKinds[name];
  const workspace=content.workspace;
  if(workspace&&(name==="parti-hakkinda"||name==="genel-baskan")){const managed=workspace.pages[name==="parti-hakkinda"?"about":"chair"];return <article className={"page-content "+(name==="genel-baskan"?"chairperson-page":"")}><div className={name==="genel-baskan"?"chairperson-grid":"about-intro"}><div className="chairperson-bio"><PageHeading title={managed.title} intro={managed.intro} label={name==="genel-baskan"?ui.aboutChairperson:ui.aboutLabel}/><RichBody blocks={managed.blocks}/></div>{managed.photo&&<figure className={name==="genel-baskan"?"chairperson-portrait":"about-chairperson"}><DevicePicture photo={managed.photo} alt={name==="genel-baskan"?managed.title:workspace.pages.chair.title}/><figcaption>{name==="genel-baskan"?<>{managed.title}<span>{managed.intro}</span></>:<Link className="about-chairperson-link" href="/genel-baskan">{ui.aboutChairpersonLink} <span aria-hidden="true">↗</span></Link>}</figcaption></figure>}</div></article>;}
  if(workspace&&name==="myk")return <div className="page-content"><PageHeading {...page} label={ui.staffLabel}/><SearchForm content={content} q={q}/>{tooLong?<p role="alert">{ui.searchLimit}</p>:<StaffGrid members={workspace.members.filter(m=>matchesQuery(m.name+" "+m.role+" "+m.label,q))}/>}</div>;

  if (kind) {
    const path=({haberler:"/haberler",gundem:"/gundem",politikalar:"/politikalar",myk:"/deneme-kadro/myk"} as const)[name as "haberler"|"gundem"|"politikalar"|"myk"];
    let entries:Entry[]=[],nextCursor:string|null=null,failure="";
    const parsed=publicListSchema.safeParse({...query,scope:"central",kind});
    try{if(Object.keys(query).some(key=>!["q","after"].includes(key))||!parsed.success)throw new PublicArchiveError("invalid");if(!tooLong){const result=await getPublicPage(parsed.data);entries=result.entries;nextCursor=result.nextCursor;}}
    catch(error){failure=error instanceof PublicArchiveError&&error.reason==="invalid"?ui.archiveInvalid:ui.archiveUnavailable;}
    const stories=(workspace?.stories??[]).filter(s=>s.kind===kind&&!query.after&&matchesQuery(s.title+" "+s.summary+" "+s.blocks.map(b=>b.text).join(" "),q));
    return <div className="page-content"><PageHeading {...page} label={name==="myk"?ui.staffLabel:kind==="politika"?ui.policiesLabel:undefined}/>{blocks&&<ManagedBlocks blocks={blocks}/>}<SearchForm content={content} q={q} placeholder={name==="politikalar"?ui.policyTopics:undefined}/>{tooLong?<p role="alert">{ui.searchLimit}</p>:failure?<p role="alert">{failure}</p>:entries.length||stories.length?<div className={`cards-grid ${name==="myk"?"staff-grid":""}`}>{[...entries.map(e=>({at:e.publishedAt,node:<Card key={e.slug} entry={e}/>})),...stories.map(s=>({at:s.date,node:<StoryCard key={s.id} story={s}/>}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(r=>r.node)}</div>:<EmptyState title={q?ui.noResults:ui.noEntries}/>}<nav className="archive-navigation" aria-label={page.title}>{(query.after||failure)&&<Link href={publicListHref(path,parsed.success?parsed.data.q:"")}>{ui.archiveFirst}</Link>}{nextCursor&&<Link href={publicListHref(path,q,nextCursor)}>{ui.archiveOlder} →</Link>}</nav></div>;
  }
  if(name==="genel-baskan")return <article className="page-content chairperson-page"><PageHeading {...page} label={ui.aboutChairperson}/><div className="chairperson-grid"><div className="chairperson-bio">{blocks?<ManagedBlocks blocks={blocks}/>:page.body.slice(0,5).map((paragraph,index)=><p key={index}>{emphasizeMotto(paragraph)}</p>)}</div><figure className="chairperson-portrait"><picture><source media="(max-width:780px)" srcSet="/images/chairperson/deneme-kisi-01-mobile.webp"/><Image unoptimized priority src="/images/chairperson/deneme-kisi-01.webp" alt={page.title} width={900} height={1100}/></picture><figcaption>{page.title}<span>{page.intro}</span></figcaption></figure></div>{!blocks&&<section className="chairperson-message">{page.body.slice(5).map((paragraph,index)=><p key={index}>{emphasizeMotto(paragraph)}</p>)}</section>}</article>;
  if (name==="parti-hakkinda") return <div className="page-content"><div className="about-intro"><div><PageHeading {...page} label={ui.aboutLabel}/>{blocks?<ManagedBlocks blocks={blocks}/>:page.body.map(p=><p key={p}>{emphasizeMotto(p)}</p>)}</div><figure className="about-chairperson"><div className="about-chairperson-photo"><picture><source media="(max-width:780px)" srcSet="/images/chairperson/deneme-kisi-01-mobile.webp"/><Image unoptimized src="/images/chairperson/deneme-kisi-01.webp" alt={content.pages["genel-baskan"].title} width={1000} height={1148}/></picture></div><figcaption><span className="eyebrow">{ui.aboutChairperson}</span><Link className="about-chairperson-link" href="/genel-baskan">{ui.aboutChairpersonLink}<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></Link></figcaption></figure></div>{content.features.documents&&<section className="content-section"><div className="section-heading"><h2>{ui.documents}</h2><Link href="/belgeler">{ui.allDocuments} →</Link></div><EmptyState title={ui.docPending}/></section>}</div>;
  if(name==="parti-tuzugu"||name==="parti-yolu")return <div className="page-content compact-page"><PageHeading {...page}/>{blocks?<ManagedBlocks blocks={blocks}/>:page.body.map((paragraph,index)=><p key={index}>{emphasizeMotto(paragraph)}</p>)}</div>;
  if (name==="katilin") return <div className="page-content"><PageHeading {...page}/>{blocks&&<ManagedBlocks blocks={blocks}/>}<div className="participation-grid">{[[ui.membership,ui.membershipDesc,ui.membershipInfo,"/katilin/uyelik","join"],[ui.volunteer,ui.volunteerDesc,ui.volunteerInfo,"/katilin/gonulluluk","volunteer"],[ui.donation,ui.donationDesc,ui.donationInfo,"/katilin/bagis","donate"]].map(([title,description,label,href,icon])=><section className="participation-card" key={href}><span className="participation-icon"><ParticipationIcon kind={icon as "join"|"volunteer"|"donate"}/></span><h2>{title}</h2><p>{description}</p><Link href={href} className="button red">{label} →</Link></section>)}</div></div>;
  if(name==="uyelik"||name==="gonulluluk")return <div className="page-content"><Link className="back-link" href="/katilin">← Bize Katılın</Link><PageHeading title={name==="uyelik"?"Üyelik Başvurusu":"Gönüllü Ol"} intro=""/><ApplicationForm kind={name==="uyelik"?"member":"volunteer"} turnstileKey={process.env.CEM_TURNSTILE_ENABLED==='true'?process.env.CEM_TURNSTILE_SITE_KEY:undefined} nonce={(await headers()).get('x-nonce')??undefined}/></div>;
  if (name==="uyelik"||name==="gonulluluk"||name==="bagis") return <div className="page-content compact-page"><Link className="back-link" href="/katilin">← {ui.back}</Link><PageHeading {...page}/><div className="info-card">{blocks?<ManagedBlocks blocks={blocks}/>:page.body.map(p=><p key={p}>{p}</p>)}<p className="subtle">{ui.emailPending}</p></div></div>;
  if (name==="iletisim") {
    const email=content.contact.email && safeMailto(content.contact.email);
    return <div className="page-content"><PageHeading {...page}/>{blocks&&<ManagedBlocks blocks={blocks}/>}<ContactOffices offices={content.contact.offices??[]} ui={ui}/>{email&&<section className="info-card contact-email"><h2>{ui.sendEmail}</h2><SiteAnchor href={email}>{content.contact.email}</SiteAnchor></section>}</div>;
  }
  if (name==="belgeler") return <div className="page-content"><PageHeading title="Belgelerimiz" intro="Partimize ait belgeler ve yayınlar."/>{content.workspace?.documents.length?<DocumentsGrid documents={content.workspace.documents} page={Number(searchValue(query,"sayfa"))||1}/>:<EmptyState title="Henüz belge bulunmuyor."/>}</div>;
  if (name==="teskilatlar") {
    const directory=await getProvinceDirectory();
    const filtered=tooLong?[]:provinces.filter(p=>matchesQuery(`${p.name} ${p.code}`,q));
    return <div className="page-content"><PageHeading {...page} label={ui.geography}/>{blocks&&<ManagedBlocks blocks={blocks}/>}<ProvinceDirectory directory={directory} codes={filtered.map(province=>province.code)} preview={content.preview} ui={ui} search={<><SearchForm content={content} q={q} placeholder={ui.provinceSearch}/>{tooLong&&<p role="alert">{ui.searchLimit}</p>}</>}/></div>;
  }
  if(name==="arama")return <SiteSearch query={query}/>;

  notFound();
}

export async function DetailPage({kind,slug}:{kind:Entry["kind"],slug:string}) {
  const content=await getContent(); const {ui}=content; const managed=content.workspace?.stories.find(s=>s.kind===kind&&s.slug===slug);if(managed)return <StoryDetail story={managed}/>;let entry:Entry|null;
  try{entry=await getPublishedEntry({kind,slug});}catch{return <div className="page-content"><p role="alert">{ui.archiveUnavailable}</p><Link href="/">{ui.goHome}</Link></div>;}
  if (!entry) notFound();
  const photos=(kind==="haber"||kind==="gundem")&&!entry.mediaId?newsPhotos(entry.slug):[];
  const list={haber:"/haberler",gundem:"/gundem",politika:"/politikalar",kisi:"/deneme-kadro/myk"}[kind];
  return <article className={`page-content detail-page ${kind==="kisi"?"profile-page":""}`}><Link href={list} className="back-link">← {ui.backList}</Link><PageHeading title={entry.title} intro={entry.summary} label={entry.category}/><div className={`detail-media ${photos.length?"news-detail-media":""}`}>{photos[0]?<NewsPhoto photo={photos[0]} alt={entry.title}/>:kind==="kisi"&&!entry.mediaId?<div className="staff-photo-placeholder" aria-hidden="true"/>:<Image unoptimized={!!entry.mediaId} src={entry.mediaId?`/medya/${entry.mediaId}`:`/illustrations/${entry.image}.svg`} alt="" width={1200} height={700}/>}</div><div className="article-grid"><div className="article-body">{entry.body.map((p,i)=><p key={i}>{p}</p>)}{photos.length>1&&<div className="news-gallery">{photos.slice(1).map(photo=><figure key={photo.desktop}><NewsPhoto photo={photo}/></figure>)}</div>}{(kind==="haber"||kind==="gundem")&&<NewsDate entry={entry}/>}<PressSource source={pressSourceFor(kind,slug,content.preview)} label={ui.pressSourceLabel}/></div>{kind==="politika"&&content.features.documents&&<aside className="info-card"><h2>{ui.related}</h2><p>{ui.docPending}</p><Link href="/belgeler">{ui.allDocuments} →</Link></aside>}</div></article>;
}

export async function ProvincePage({slug,district}:{slug:string,district?:string}) {
  const content=await getContent(),province=provinces.find(p=>p.slug===slug);if(!province)notFound();
  const organisation=await getPublishedOrganisation(province.code),tenant=(await headers()).get("x-cem-province");
  if(tenant&&(tenant!==province.code||!organisation))notFound();
  const {ui}=content;
  if(content.workspace){const key=province.code+(district?":"+district:""),office=content.workspace.offices.find(o=>o.key===key);if(district&&!geographicDistrict(province.code,district))notFound();if(!office)return <NoOrganisation title={province.name+(district?" / "+geographicDistrict(province.code,district)?.name:"")}/>;const info:Organisation["office"]={president:office.name,bio:office.bio||null,email:office.email||null,address:office.address||null,location:office.latitude!==null&&office.longitude!==null?{latitude:office.latitude,longitude:office.longitude}:null};const stories=content.workspace.stories.filter(s=>s.kind==="haber"&&s.province===province.code&&(!district||s.district===district));return <div className="page-content"><Link className="back-link" href="/teskilatlar">← İl ve İlçe Başkanlıkları</Link><PageHeading title={province.name+(district?" / "+geographicDistrict(province.code,district)?.name:"")} intro=""/><OfficeNews office={info} label={office.role||((district?geographicDistrict(province.code,district)?.name:province.name)+(district?" İlçe Başkanı":" İl Başkanı"))} photo={office.photo??undefined} phone={office.phone||undefined} news={[]} stories={stories} ui={ui}/>{!district&&<section className="content-section"><h2>İlçelerimiz</h2><DistrictSelector code={province.code} districts={geographicDistricts(province.code)} published={geographicDistricts(province.code).map(d=>({slug:d.slug,active:content.workspace!.offices.some(o=>o.key===province.code+":"+d.slug)}))} ui={ui}/></section>}</div>;}
  if(district){
    const geographic=geographicDistrict(province.code,district),selected=organisation?.districts.find(d=>d.slug===district),legacyPreview=content.preview&&slug==="istanbul"&&district==="besiktas";
    if(!geographic&&!selected&&!legacyPreview)notFound();
    const name=geographic?.name??selected?.name??"Beşiktaş",office:Organisation["office"]=selected?.office??emptyOffice;
    const localNews=regionalNews(content.entries,newsLocations(content.preview),province.code,district);
    return <div className="page-content"><Link className="back-link" href={"/teskilatlar/"+slug+"#ilce-secimi"}>← {province.name}</Link><PageHeading title={province.name+" / "+name} intro="" label={ui.geography}/><OfficeNews office={office} label={name+" İlçe Başkanı"} news={localNews} ui={ui}/></div>;
  }
  const visible=organisation??{provinceCode:province.code,active:null,office:emptyOffice,districts:content.preview&&slug==="istanbul"?[{slug:"besiktas",name:"Beşiktaş",active:null,office:emptyOffice}]:[]};
  const news=content.preview?regionalNews(content.entries,newsLocations(true),province.code):organisation?(await getProvinceNews(province.code)):[];
  return <div className="page-content"><Link className="back-link" href="/teskilatlar">← {ui.organizations}</Link><PageHeading title={province.name} intro={ui.provinceNotice} label={ui.geography}/><ProvinceLayout organisation={visible} slug={slug} news={news} agenda={content.preview?[]:content.entries.filter(entry=>entry.kind==="gundem")} ui={ui}/></div>;
}
