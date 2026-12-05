import Image from "next/image";
import assets from "@/content/news-assets.json";
import type {Entry} from "@cem/core";
type Photo={desktop:string;mobile:string;source:string};
export function newsPhotos(slug:string):Photo[]{return Object.hasOwn(assets,slug)?(assets as Record<string,Photo[]>)[slug]!:[];}
export function NewsPhoto({photo,alt=""}:{photo:Photo;alt?:string}){return <picture><source media="(max-width:780px)" srcSet={photo.mobile}/><Image unoptimized src={photo.desktop} alt={alt} width={1440} height={960}/></picture>;}
export function NewsDate({entry}:{entry:Pick<Entry,"publishedAt">}){return <time className="news-date" dateTime={entry.publishedAt}>{new Intl.DateTimeFormat("tr-TR",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Istanbul"}).format(new Date(entry.publishedAt))}</time>;}
