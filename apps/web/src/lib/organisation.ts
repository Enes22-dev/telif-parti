import {getContent} from "./content";
import "server-only";
import { publishedOrganisationSchema,provinceDirectorySchema,organisationSearchSchema } from "@cem/core/organisation";
import { provinces,entrySchema,publicEntries } from "@cem/core";
import { z } from "zod";
import { boundedJson } from "./bounded-json";
import { getInternalAdmin } from "./internal-admin";
export async function getProvinceNews(code:string){
  if(!provinces.some(province=>province.code===code)||process.env.CEM_CONTENT_MODE==="preview"||process.env.NODE_ENV==="development")return [];
  try{
    const origin=new URL(process.env.CEM_ADMIN_ORIGIN??"");if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)return [];
    const response=await getInternalAdmin(`/api/public/province-news/${code}`,origin.origin);
    if(!response.ok)return [];const value=z.object({entries:z.array(entrySchema).max(100)}).strict().parse(await boundedJson(response));
    return publicEntries(value.entries).filter(entry=>entry.kind==="haber");
  }catch{return [];}
}
export async function getOrganisationSearch(query:string){
  if(!query.trim()||query.length>120||process.env.CEM_CONTENT_MODE==="preview"||process.env.NODE_ENV==="development")return [];
  try{
    const origin=new URL(process.env.CEM_ADMIN_ORIGIN??"");if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)return [];
    const response=await getInternalAdmin(`/api/public/organisation-search?q=${encodeURIComponent(query)}`,origin.origin);
    return response.ok?organisationSearchSchema.parse(await boundedJson(response)):[];
  }catch{return [];}
}
export async function getProvinceDirectory(){
  const w=(await getContent()).workspace;if(w)return provinces.map(p=>({code:p.code,active:w.offices.some(o=>o.key===p.code),siteReady:false}));
  if(process.env.CEM_CONTENT_MODE==="preview"||process.env.NODE_ENV==="development")return [];
  try{
    const origin=new URL(process.env.CEM_ADMIN_ORIGIN??"");if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)return [];
    const response=await getInternalAdmin("/api/public/provinces",origin.origin);
    return response.ok?provinceDirectorySchema.parse(await boundedJson(response)):[];
  }catch{return [];}
}
export async function getPublishedOrganisation(code:string){
  if(!provinces.some(province=>province.code===code)||process.env.CEM_CONTENT_MODE==="preview"||process.env.NODE_ENV==="development")return null;
  try{
    const origin=new URL(process.env.CEM_ADMIN_ORIGIN??"");if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)return null;
    const response=await getInternalAdmin(`/api/public/organisation/${code}`,origin.origin);
    if(!response.ok)return null;const value=publishedOrganisationSchema.parse(await boundedJson(response));
    return value.provinceCode===code&&value.active===true?value:null;
  }catch{return null;}
}
