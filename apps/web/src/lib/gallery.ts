import {z} from "zod";
import type {Entry} from "@cem/core";
import {publicEntries} from "@cem/core";
import {publishedArticles,type Article} from "./editorial";
import type {FeedPost} from "./social-preview";
import data from "../content/gallery.json";
const asset=z.string().max(300).refine(v=>/^\/(?:images|preview)\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpg|jpeg|mp4|webm)$/.test(v)||/^\/medya\/[0-9a-f-]{36}$/.test(v),"Invalid local media");
export const gallerySelectionSchema=z.object({kind:z.enum(["haber","gundem","makale"]),slug:z.string().min(1).max(160),photos:z.array(asset).max(100).default([]),videos:z.array(z.object({src:asset,poster:asset.optional()}).strict()).max(50).default([])}).strict();
export const gallerySchema=z.object({selections:z.array(gallerySelectionSchema).max(500)}).strict();
export type GalleryItem={id:string;title:string;type:"image"|"video";src:string;poster?:string;publishedAt:string};
export function galleryItems(selections:z.infer<typeof gallerySelectionSchema>[],entries:Entry[],articles:Article[],social:FeedPost[],now=new Date()):GalleryItem[]{
 const visible=[...publicEntries(entries,now),...publishedArticles(articles,now)];
 const rows:GalleryItem[]=selections.flatMap(selection=>{const entry=visible.find(e=>e.kind===selection.kind&&e.slug===selection.slug);if(!entry)return [];return [...selection.photos.map((src,index)=>({id:entry.kind+":"+entry.slug+":photo:"+index,type:"image" as const,src,title:entry.title,publishedAt:entry.publishedAt})),...selection.videos.map((video,index)=>({id:entry.kind+":"+entry.slug+":video:"+index,type:"video" as const,...video,title:entry.title,publishedAt:entry.publishedAt}))];});
 for(const post of social){if(!Number.isFinite(Date.parse(post.publishedAt))||new Date(post.publishedAt)>now)continue;const src=post.type==="video"?post.video:post.poster;if(!src||!asset.safeParse(src).success)continue;rows.push({id:"social:"+post.platform+":"+post.id,type:post.type,title:post.caption.split("\n")[0].slice(0,160)||"Sosyal medya paylaşımı",src,poster:post.type==="video"&&asset.safeParse(post.poster).success?post.poster:undefined,publishedAt:post.publishedAt});}
 const seen=new Set<string>();return rows.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).filter(row=>{const key=row.type+":"+row.src;if(seen.has(key))return false;seen.add(key);return true;});
}
export function gallerySelections(preview:boolean){return preview?gallerySchema.parse(data).selections:[];}
