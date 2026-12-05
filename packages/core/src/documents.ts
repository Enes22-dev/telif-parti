import { z } from "zod";

export const defaultDocumentCategories=[
  {id:"tuzuk",label:"Tüzük ve Yönetmelikler"},
  {id:"aciklamalar",label:"Açıklamalar"},
  {id:"raporlar",label:"Raporlar"},
  {id:"diger",label:"Diğer"}
];

// Documents are separate from news: no arbitrary URL, HTML, SQL or file path.
export const documentDraftSchema=z.object({
  slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  title:z.string().trim().min(1).max(160),
  summary:z.string().trim().max(1000),
  categoryId:z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/),
  fileId:z.string().uuid().nullable().optional()
}).strict();
export const documentWriteSchema=z.object({
  scope:z.literal("central"),
  document:documentDraftSchema,
  expectedVersion:z.number().int().min(0).max(2147483646)
}).strict();
export type DocumentDraft=z.infer<typeof documentDraftSchema>;
export const documentFileLimit=16*1024*1024;
export const documentFileRejectSchema=z.object({id:z.string().uuid()}).strict();
export const documentFileRejectedReplySchema=z.object({id:z.string().uuid(),state:z.literal("REJECTED")}).strict();
export const documentFilesSchema=z.array(z.object({id:z.string().uuid(),bytes:z.number().int().positive().max(documentFileLimit),state:z.enum(["PENDING","REJECTED"]),createdAt:z.string().datetime()}).strict()).max(100);
