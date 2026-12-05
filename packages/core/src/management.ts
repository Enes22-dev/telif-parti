import { z } from "zod";

export const managementScopeSchema=z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/);
const query=z.string().trim().max(80).refine(value=>!/[\x00-\x1f\x7f]/.test(value));
export const managementListSchema=z.object({scope:managementScopeSchema,after:z.string().uuid().optional(),q:query.optional(),kind:z.preprocess(value=>value===""?undefined:value,z.enum(["haber","gundem","politika","kisi"]).optional())}).strict();
export const documentListSchema=managementListSchema.omit({kind:true}).extend({scope:z.literal("central")}).strict();
export const managementPageSize=50;
export type ManagementListQuery=z.infer<typeof managementListSchema>;
export type ManagementListPath="/yonetim/icerikler"|"/yonetim/belgeler"|"/tasarim/kayitlar";
export function managementListHref(path:ManagementListPath,value:ManagementListQuery,after?:string){
  const parsed=managementListSchema.parse({...value,after});
  const params=new URLSearchParams();params.set("scope",parsed.scope);
  if(parsed.q)params.set("q",parsed.q);if(parsed.kind)params.set("kind",parsed.kind);if(parsed.after)params.set("after",parsed.after);
  return `${path}?${params.toString()}`;
}
// Prisma contains uses LIKE/ILIKE. Search literal punctuation, not caller-supplied wildcard patterns.
export function literalManagementSearch(value:string){return query.parse(value).replace(/[\\%_]/g,"\\$&");}
