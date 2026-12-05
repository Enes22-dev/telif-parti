import { z } from "zod";
import { mediaScopeSchema,mediaLibrarySchema } from "./media";
import { documentFilesSchema } from "./documents";
export const fileLibraryPageSize=24;
export const fileLibraryQuerySchema=z.object({scope:mediaScopeSchema,after:z.string().uuid().optional()}).strict();
export const documentLibraryQuerySchema=fileLibraryQuerySchema.extend({scope:z.literal("central").default("central")});
const cursor=z.string().uuid().nullable();
export const mediaLibraryPageSchema=z.object({records:mediaLibrarySchema.max(fileLibraryPageSize),nextCursor:cursor}).strict().refine(value=>value.nextCursor===null||(value.records.length===fileLibraryPageSize&&value.records.at(-1)?.id===value.nextCursor));
export const documentLibraryPageSchema=z.object({records:documentFilesSchema.max(fileLibraryPageSize),nextCursor:cursor}).strict().refine(value=>value.nextCursor===null||(value.records.length===fileLibraryPageSize&&value.records.at(-1)?.id===value.nextCursor));
export function fileLibraryParams(params:URLSearchParams,documents=false){
  if([...params.keys()].some(key=>!['scope','after'].includes(key))||params.getAll('scope').length>1||params.getAll('after').length>1||(documents&&params.has('scope')))throw new Error("Invalid library query");
  const value={scope:documents?'central':params.get('scope')??undefined,...(params.has('after')?{after:params.get('after')}:{} )};
  return (documents?documentLibraryQuerySchema:fileLibraryQuerySchema).parse(value);
}
