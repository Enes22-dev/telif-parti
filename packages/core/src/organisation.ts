import { z } from "zod";
import { provinces,matchesQuery } from "./index";
import { effectiveActive, safeMailto } from "./security";
const nullableText=z.string().trim().min(1).max(2000).nullable();
export function presidentXUrl(handle:string|null|undefined){return handle&&/^[A-Za-z0-9_]{1,15}$/.test(handle)?`https://x.com/${handle}`:null;}
export const officeSchema=z.object({president:nullableText,bio:nullableText,photoMediaId:z.string().uuid().nullable().optional(),bannerMediaId:z.string().uuid().nullable().optional(),xHandle:z.string().regex(/^[A-Za-z0-9_]{1,15}$/).nullable().optional(),email:z.string().max(254).refine(value=>safeMailto(value)!==null,"Geçerli bir e-posta girin.").nullable(),address:nullableText,location:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).strict().nullable()}).strict();
export const organisationSchema=z.object({provinceCode:z.string().refine(value=>provinces.some(province=>province.code===value)),active:z.boolean().nullable(),office:officeSchema,districts:z.array(z.object({slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),name:z.string().trim().min(1).max(100),active:z.boolean().nullable(),office:officeSchema}).strict()).max(100)}).strict().superRefine((value,ctx)=>{
  if(new Set(value.districts.map(district=>district.slug)).size!==value.districts.length)ctx.addIssue({code:"custom",message:"İlçe kısa adları tekrarlanamaz."});
  if(new TextEncoder().encode(JSON.stringify(value)).length>65536)ctx.addIssue({code:"custom",message:"Teşkilat verisi 64 KiB sınırını aşıyor."});
});
export type Organisation=z.infer<typeof organisationSchema>;
// A provider response must never make inactive district office details public.
export const publishedOrganisationSchema=organisationSchema.refine(value=>value.active===true).transform(value=>({...value,districts:value.districts.filter(district=>district.active===true)}));
export const emptyOffice={president:null,bio:null,email:null,address:null,location:null};
export const districtCreateSchema=z.object({
  provinceCode:organisationSchema.shape.provinceCode,
  slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).refine(value=>value!=="haberler","Bu kısa ad ayrılmıştır."),
  name:z.string().trim().min(2).max(100).refine(value=>!/[\u0000-\u001f\u007f]/.test(value)),
  expectedProvinceVersion:z.number().int().min(1).max(2147483646)
}).strict().refine(value=>value.slug===districtSlug(value.name),"Kısa ad ilçe adıyla eşleşmelidir.");
export function districtSlug(name:string){return name.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/ı/g,"i").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,100).replace(/-$/g,"");}
export const organisationSearchSchema=z.array(z.object({provinceCode:z.string().refine(code=>provinces.some(province=>province.code===code)),districtSlug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).nullable(),name:z.string().min(1).max(100),president:nullableText}).strict()).max(50);
export function searchOrganisations(values:Organisation[],query:string){
  if(!query.trim()||query.length>120)return [];
  const results:z.infer<typeof organisationSearchSchema>=[];
  for(const value of values){
    if(value.active!==true)continue;
    const province=provinces.find(province=>province.code===value.provinceCode);if(!province)continue;
    if(matchesQuery(`${province.name} ${province.code} il başkanlığı teşkilat ${value.office.president??""} ${value.office.bio??""}`,query))results.push({provinceCode:province.code,districtSlug:null,name:province.name,president:value.office.president});
    for(const district of value.districts){if(district.active===true&&matchesQuery(`${province.name} ${district.name} ilçe başkanlığı teşkilat ${district.office.president??""} ${district.office.bio??""}`,query))results.push({provinceCode:province.code,districtSlug:district.slug,name:district.name,president:district.office.president});if(results.length>=50)return results.slice(0,50);}
    if(results.length>=50)return results.slice(0,50);
  }
  return results;
}
export function provinceForHost(host:string|null,codes:string|undefined){
  if(!host||!codes||codes.length>242)return null;
  const enabled=codes.split(",");
  if(enabled.some(code=>!provinces.some(province=>province.code===code))||new Set(enabled).size!==enabled.length)return null;
  return provinces.find(province=>enabled.includes(province.code)&&host.toLowerCase()===`${province.slug}.denemeparti.example`)??null;
}
export const provinceDirectorySchema=z.array(z.object({code:z.string().refine(value=>provinces.some(province=>province.code===value)),active:z.boolean().nullable(),siteReady:z.boolean()}).strict()).max(81).refine(rows=>new Set(rows.map(row=>row.code)).size===rows.length,"Duplicate province");
export function districtStatus(value:Organisation,slug:string):boolean|null {const district=value.districts.find(item=>item.slug===slug);return district?effectiveActive(value.active,district.active):null;}

