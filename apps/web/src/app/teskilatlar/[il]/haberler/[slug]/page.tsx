import Image from "next/image";
import Link from "../../../../../components/site-link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { provinces } from "@cem/core";
import { getPublishedOrganisation } from "../../../../../lib/organisation";
import { getContent,getPublishedEntry } from "../../../../../lib/content";
export default async function ProvinceNewsDetail({params}:{params:Promise<{il:string;slug:string}>}){
  const {il,slug}=await params,province=provinces.find(value=>value.slug===il);if(!province)notFound();
  const tenant=(await headers()).get("x-cem-province");if(tenant&&tenant!==province.code)notFound();
  if(!await getPublishedOrganisation(province.code))notFound();
  const {ui}=await getContent();
  let entry;try{entry=await getPublishedEntry({scope:`il:${province.code}`,kind:"haber",slug});}catch{return <div className="page-content"><p role="alert">{ui.archiveUnavailable}</p><Link href={`/teskilatlar/${il}`}>{province.name}</Link></div>;}if(!entry)notFound();
  return <article className="page-content detail-page"><Link className="back-link" href={`/teskilatlar/${il}`}>← {province.name}</Link><span className="eyebrow">{entry.category}</span><h1>{entry.title}</h1><p>{entry.summary}</p><div className="detail-media"><Image unoptimized={!!entry.mediaId} src={entry.mediaId?`/medya/${entry.mediaId}`:`/illustrations/${entry.image}.svg`} alt="" width={1200} height={700}/></div><div className="article-body">{entry.body.map((paragraph,index)=><p key={index}>{paragraph}</p>)}</div><Link href="/gundem">{ui.highlights} →</Link></article>;
}
