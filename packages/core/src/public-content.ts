import {z} from 'zod';
import {entrySchema,normalizeSearch,type Entry} from './index';
import {mediaScopeSchema} from './media';
export const publicPageSize=24;
export const publicKinds=z.enum(['haber','gundem','politika','kisi']);
const search=z.string().trim().max(120).refine(value=>!/[\x00-\x1f\x7f]/.test(value)&&value.split(/\s+/).filter(Boolean).length<=12).default('');
export const publicListSchema=z.object({scope:mediaScopeSchema.default('central'),kind:publicKinds.optional(),q:search,after:z.string().uuid().optional()}).strict();
export const publicLookupSchema=z.object({scope:mediaScopeSchema.default('central'),kind:publicKinds,slug:entrySchema.shape.slug}).strict();
export const publicPageSchema=z.object({entries:z.array(entrySchema).max(publicPageSize),nextCursor:z.string().uuid().nullable()}).strict();
export const publicDetailSchema=z.object({entry:entrySchema}).strict();
export function entrySearchText(entry:Entry){return normalizeSearch([entry.title,entry.summary,entry.category,...entry.body].join(' '));}
export function publicQueryParams(params:URLSearchParams,detail=false){
 if([...params.keys()].some(key=>!['scope','kind',...(detail?['slug']:['q','after'])].includes(key))||[...new Set(params.keys())].some(key=>params.getAll(key).length!==1))throw new Error('Invalid public query');
 return detail?publicLookupSchema.parse(Object.fromEntries(params)):publicListSchema.parse(Object.fromEntries(params));
}
export function publicListHref(path:'/deneme-haber'|'/makaleler'|'/basinda-biz'|'/haberler'|'/gundem'|'/politikalar'|'/deneme-kadro/myk'|'/arama',q:string,after?:string){
 const value=publicListSchema.parse({q,after}),params=new URLSearchParams();if(value.q)params.set('q',value.q);if(value.after)params.set('after',value.after);return params.size?`${path}?${params}`:path;
}
