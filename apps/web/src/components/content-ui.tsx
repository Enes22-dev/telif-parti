import Image from "next/image";
import {NewsPhoto,NewsDate,newsPhotos} from "./news-media";
import { staffPhoto } from "@/lib/staff-photos";
import Link from "./site-link";
import { entryHref, type Entry, type SiteContent } from "@cem/core";

export function PageHeading({title,intro,label}: {title:string,intro:string,label?:string}) {
  return <div className="page-heading">{label && <span className="eyebrow">{label}</span>}<h1>{title}</h1><p>{intro}</p></div>;
}
export function Card({entry}: {entry:Entry}) {
  const portrait=entry.kind==="kisi"?staffPhoto(entry.slug):null;
  const newsPhoto=(entry.kind==="haber"||entry.kind==="gundem")&&!entry.mediaId?newsPhotos(entry.slug)[0]:null;
  const card=<><div className={`card-image ${entry.image} ${newsPhoto?.desktop.startsWith("/images/agenda/")?"message-cover":""}`}>{newsPhoto?<NewsPhoto photo={newsPhoto}/>:entry.kind==="kisi"&&!entry.mediaId&&!portrait?<div className="staff-photo-placeholder" aria-hidden="true"/>:<Image unoptimized={!!entry.mediaId||!!portrait} src={entry.mediaId?`/medya/${entry.mediaId}`:portrait??`/illustrations/${entry.image}.svg`} alt="" width={720} height={460}/>}</div><div className="card-copy"><span className="eyebrow">{entry.category}</span><h3>{entry.title}</h3><p>{entry.summary}</p>{(entry.kind==="haber"||entry.kind==="gundem")&&<NewsDate entry={entry}/>} {entry.kind!=="kisi"&&<span className="card-read-more">Devamını oku</span>}</div></>;
  return entry.kind==="kisi"?<article id={entry.slug} className="content-card staff-static-card">{card}</article>:<Link className={`content-card ${entry.kind==="haber"||entry.kind==="gundem"?"editorial-card":""}`} href={entryHref(entry)}>{card}</Link>;
}
export function EmptyState({title,description}: {title:string,description?:string}) {
  return <div className="empty-state"><span className="empty-marker" aria-hidden="true">—</span><h2>{title}</h2>{description && <p>{description}</p>}</div>;
}
export function SearchForm({content,q,placeholder,category}: {content:SiteContent,q?:string,placeholder?:string,category?:string}) {
  return <form className="search-form" method="get">{category&&<input type="hidden" name="kategori" value={category}/>}<label className="sr-only" htmlFor="q">{content.ui.search}</label><input id="q" name="q" type="search" maxLength={120} defaultValue={q} placeholder={placeholder ?? content.ui.searchPlaceholder}/><button type="submit">{content.ui.search} <span aria-hidden="true">↗</span></button></form>;
}

