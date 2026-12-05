import { z } from "zod";
export const uploadedMediaReply=z.object({id:z.string().uuid(),type:z.enum(['image','video']).optional(),width:z.number().int().min(1).max(1920),height:z.number().int().min(1).max(1920)}).strict();
export const removedFileReply=z.object({deleted:z.literal(true),fileRemoved:z.boolean()}).strict();
