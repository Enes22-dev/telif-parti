import {z} from "zod";
import {entrySchema,publicEntries,type Entry} from "@cem/core";
import data from "../content/editorial.json";
export const articleSchema=entrySchema.omit({kind:true}).extend({kind:z.literal("makale")});
export type Article=z.infer<typeof articleSchema>;
const sourceUrl=z.string().max(2048).url().refine(value=>{try{const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password&&!/[\u0000-\u0020\u007f]/.test(value);}catch{return false;}},"Invalid press source");
export const pressReferenceSchema=z.object({kind:z.enum(["haber","gundem","makale"]),slug:entrySchema.shape.slug,source:z.object({label:z.string().trim().min(1).max(120).optional(),url:sourceUrl}).strict().nullable().optional()}).strict();
export type PressReference=z.infer<typeof pressReferenceSchema>;
export const editorialSchema=z.object({articles:z.array(articleSchema).max(500),press:z.array(pressReferenceSchema).max(500)}).strict().superRefine((value,ctx)=>{
 for(const rows of [value.articles.map(a=>a.slug),value.press.map(p=>`${p.kind}:${p.slug}`)])if(new Set(rows).size!==rows.length)ctx.addIssue({code:"custom",message:"Duplicate editorial identity"});
});
export function editorialContent(preview:boolean){return preview?editorialSchema.parse(data):{articles:[] as Article[],press:[] as PressReference[]};}
export function publishedArticles(articles:Article[],now=new Date()){return articles.filter(a=>a.published&&new Date(a.publishedAt)<=now).sort((a,b)=>new Date(b.publishedAt).getTime()-new Date(a.publishedAt).getTime());}
export function pressEntries(references:PressReference[],entries:Entry[],articles:Article[],now=new Date()){
 const visible=[...publicEntries(entries,now),...publishedArticles(articles,now)];
 return references.flatMap(reference=>{const entry=visible.find(e=>e.kind===reference.kind&&e.slug===reference.slug);return entry?[{entry,reference}]:[];}).sort((a,b)=>new Date(b.entry.publishedAt).getTime()-new Date(a.entry.publishedAt).getTime());
}
export function pressSourceFor(kind:string,slug:string,preview:boolean){return editorialContent(preview).press.find(p=>p.kind===kind&&p.slug===slug)?.source??null;}

export function cemNewsEntries(entries:Entry[],articles:Article[],now=new Date()){return [...publicEntries(entries,now).filter(entry=>entry.kind==="haber"||entry.kind==="gundem"),...publishedArticles(articles,now)].sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.slug.localeCompare(b.slug));}
