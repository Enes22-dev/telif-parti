import {z} from "zod";
import {provinces} from "./index";
import {geographicDistrict} from "./district-directory";
export function formatContactPhone(value:string){
 const digits=value.replace(/[^0-9]/g,"").slice(0,11);
 return [digits.slice(0,4),digits.slice(4,7),digits.slice(7,9),digits.slice(9,11)].filter(Boolean).join(" ");
}
const singleLine=(max:number)=>z.string().trim().min(2,"Bu alan en az 2 karakter olmalıdır.").max(max).refine(v=>!/[\u0000-\u001f\u007f]/.test(v),"Geçersiz karakter.");
export const contactDraftSchema=z.object({
 name:singleLine(120).refine(v=>v.split(/\s+/).length>=2,"Adınızı ve soyadınızı yazın."),
 phone:z.string().regex(/^0[0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2}$/, "Telefon 0 ile başlamalı ve 11 rakam olmalıdır."),
 province:z.string().refine(v=>provinces.some(p=>p.code===v),"İl seçin."),
 district:z.string().min(1,"İlçe seçin."),
 email:z.string().trim().max(254).email("Geçerli bir e-posta adresi yazın.").refine(v=>{const domain=v.split("@")[1]?.toLowerCase();return !!domain&&domain.includes(".")&&!/\.(?:invalid|test|localhost|example)$/.test(domain)&&!["example.com","example.org","example.net"].includes(domain);},"Geçerli bir e-posta alan adı yazın."),
 subject:singleLine(160),message:z.string().trim().min(10,"Mesaj en az 10 karakter olmalıdır.").max(5000,"Mesaj en fazla 5000 karakter olabilir.").refine(v=>!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v),"Geçersiz karakter.")
}).strict().superRefine((v,ctx)=>{if(!geographicDistrict(v.province,v.district))ctx.addIssue({code:"custom",path:["district"],message:"Seçilen ile ait bir ilçe seçin."});});
