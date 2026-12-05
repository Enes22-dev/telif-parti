import { z } from "zod";
export const mediaScopeSchema=z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/);
export const mediaLibrarySchema=z.array(z.object({
  id:z.string().uuid(),kind:z.enum(['image','video']).default('image'),duration:z.number().positive().max(180).nullable().optional(),width:z.number().int().min(1).max(1920),height:z.number().int().min(1).max(1920),
  bytes:z.number().int().min(1).max(50*1024*1024),createdAt:z.string().datetime(),
  title:z.string().max(160).nullable().optional(),gallery:z.boolean().optional()
}).strict().refine(v=>v.kind==='video'||v.bytes<=2*1024*1024)).max(100);
