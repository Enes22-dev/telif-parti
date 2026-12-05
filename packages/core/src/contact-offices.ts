import {z} from "zod";
export const contactOfficesSchema=z.array(z.object({title:z.string().trim().min(1).max(120),address:z.string().trim().min(1).max(500)}).strict()).max(5);
