import {z} from "zod";
import {provinces,publicEntries,type Entry} from "@cem/core";
import {geographicDistrict} from "@cem/core/district-directory";
import data from "../content/news-locations.json";
export const newsLocationSchema=z.object({slug:z.string().min(1).max(160),provinceCode:z.string().refine(code=>provinces.some(p=>p.code===code)).nullable(),districtSlug:z.string().max(100).nullable()}).strict().superRefine((value,ctx)=>{if(value.districtSlug&&(!value.provinceCode||!geographicDistrict(value.provinceCode,value.districtSlug)))ctx.addIssue({code:"custom",message:"İlçe seçilen ile ait olmalı"});});
export const newsLocationsSchema=z.array(newsLocationSchema).max(500).refine(rows=>new Set(rows.map(r=>r.slug)).size===rows.length);
export function newsLocations(preview:boolean){return preview?newsLocationsSchema.parse(data):[];}
export function regionalNews(entries:Entry[],locations:z.infer<typeof newsLocationSchema>[],provinceCode?:string,districtSlug?:string,now=new Date()){return publicEntries(entries,now).filter(entry=>{if(entry.kind!=="haber")return false;if(!provinceCode)return true;const location=locations.find(row=>row.slug===entry.slug);return location?.provinceCode===provinceCode&&(!districtSlug||location.districtSlug===districtSlug);}).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));}
