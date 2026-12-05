// Panel search over decrypted applications. Only non-identifying fields are searchable; national ID,
// serial, phone, e-mail, address, birth date, references and notes are deliberately excluded so the
// masked list cannot be used to guess or confirm those values.
import {z} from 'zod';
import {provinces} from './index';
import {geographicDistricts} from './district-directory';
const text=(max:number)=>z.string().trim().max(max).regex(/^[^\u0000-\u001f\u007f<>]*$/).optional().default('');
export const participationQuerySchema=z.object({
 kind:z.enum(['member','volunteer']),
 page:z.coerce.number().int().min(1).max(1000).default(1),
 q:text(100),profession:text(80),area:text(80),birthPlace:text(80),
 province:z.string().regex(/^(|0[1-9]|[1-7][0-9]|8[01])$/).optional().default('')
}).strict();
export type ParticipationQuery=z.infer<typeof participationQuerySchema>;
export const PARTICIPATION_PAGE_SIZE=5;
/** Case- and Turkish-letter-insensitive form: "Çanakkale" ≈ "canakkale", "Ağrı" ≈ "agri". */
export function fold(value:string){return value.toLocaleLowerCase('tr').replace(/ç/g,'c').replace(/ğ/g,'g').replace(/ı/g,'i').replace(/ö/g,'o').replace(/ş/g,'s').replace(/ü/g,'u').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ').trim();}
type Record_={name:string;details?:{firstName?:string;lastName?:string;profession?:string;areas?:string[];province?:string;district?:string;birthPlace?:string;education?:string;region?:string}};
export function provinceName(code:string){return provinces.find(p=>p.code===code)?.name??code;}
export function districtName(province:string,slug:string){return geographicDistricts(province).find(d=>d.slug===slug)?.name??slug;}
/** Free text matches any searchable field; field filters narrow to that field only. */
export function participationMatches(record:Record_,query:ParticipationQuery){
 const d=record.details??{},province=d.province??'',areas=(d.areas??[]).map(fold);
 if(query.province&&province!==query.province)return false;
 if(query.birthPlace&&fold(d.birthPlace??'')!==fold(query.birthPlace))return false;
 if(query.profession&&!fold(d.profession??'').includes(fold(query.profession)))return false;
 if(query.area&&!areas.some(a=>a.includes(fold(query.area))))return false;
 if(query.q){const words=fold(query.q).split(' ').filter(Boolean);const haystack=[record.name,d.firstName,d.lastName,d.profession,...(d.areas??[]),province?provinceName(province):'',province&&d.district?districtName(province,d.district):'',d.birthPlace,d.education,d.region].filter(Boolean).map(v=>fold(String(v))).join(' | ');if(!words.every(w=>haystack.includes(w)))return false;}
 return true;
}
