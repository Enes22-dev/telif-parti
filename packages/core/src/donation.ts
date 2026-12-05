import {z} from "zod";
export function normalizeIban(value:string){return value.replace(/ /g,"").toUpperCase();}
export function validTurkishIban(value:string){const iban=normalizeIban(value);if(!/^TR[0-9]{24}$/.test(iban))return false;const rotated=iban.slice(4)+iban.slice(0,4);let mod=0;for(const char of rotated){for(const digit of (/[A-Z]/.test(char)?String(char.charCodeAt(0)-55):char))mod=(mod*10+Number(digit))%97;}return mod===1;}
export const donationAccountSchema=z.object({currency:z.enum(["TRY","USD","EUR"]),iban:z.string().max(40).refine(validTurkishIban,"Geçerli Türkiye IBAN numarası girin.").transform(normalizeIban),bank:z.string().trim().min(1).max(160).optional(),holder:z.string().trim().min(1).max(160).optional()}).strict();
export const donationAccountsSchema=z.array(donationAccountSchema).max(3).refine(rows=>new Set(rows.map(r=>r.currency)).size===rows.length,"Her para birimi bir kez tanımlanabilir.");
export type DonationAccount=z.infer<typeof donationAccountSchema>;
