import {z} from "zod";
import {provinces} from "./index";
import {districtSlug} from "./organisation";
import input from "./data/districts-01-81.json";
const district=z.object({slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),name:z.string().trim().min(2).max(100).refine(v=>!/[\u0000-\u001f\u007f<>]/.test(v))}).strict().refine(d=>d.slug===districtSlug(d.name));
export const geographicDistrictDirectorySchema=z.array(z.object({provinceCode:z.string().refine(v=>provinces.some(p=>p.code===v)&&Number(v)<=81),districts:z.array(district).min(1).max(100).refine(a=>new Set(a.map(d=>d.slug)).size===a.length)}).strict()).length(81).refine(a=>new Set(a.map(p=>p.provinceCode)).size===81);
const directory=geographicDistrictDirectorySchema.parse(input);
export function geographicDistricts(code:string){return directory.find(p=>p.provinceCode===code)?.districts??[];}
export function geographicDistrict(code:string,slug:string){return geographicDistricts(code).find(d=>d.slug===slug)??null;}
