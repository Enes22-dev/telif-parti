import {donationAccountsSchema} from "./donation";
import { z } from "zod";
import {contactOfficesSchema} from "./contact-offices";
import { safeTarget } from "./security";
export { effectiveActive, safeMailto, safeTarget } from "./security";

const text = z.string().trim().min(1).max(8000);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const target = z.string().max(300).refine(safeTarget, "Unsafe target");
export const entrySchema = z.object({
  slug, title: text, summary: text, body: z.array(text).max(30),
  kind: z.enum(["haber", "gundem", "politika", "kisi"]),
  category: text, published: z.boolean(), publishedAt: z.string().datetime(),
  image: z.enum(["square", "nature", "library", "portrait"])
  ,mediaId:z.string().uuid().nullable().optional()
}).strict();
export const contentSchema = z.object({
  preview: z.boolean(), brand: text,
  donationAccounts:donationAccountsSchema.default([]),
  features:z.object({documents:z.boolean().default(false),womenBranch:z.boolean().default(false),youthBranch:z.boolean().default(false)}).strict().default({documents:false,womenBranch:false,youthBranch:false}),
  ui: z.record(z.string().max(100), text),
  navigation: z.array(z.object({ label: text, href: target.optional(), children: z.array(z.object({label: text, href: target}).strict()).optional() }).strict()).max(10),
  pages: z.record(slug, z.object({title: text, intro: text, body: z.array(text).max(30)}).strict()),
  entries: z.array(entrySchema).max(500),
  documentCategories: z.array(text).max(30),
  contact: z.object({email: z.string().email().nullable(), address: text.nullable(), offices:contactOfficesSchema.optional()}).strict()
}).strict();
export type SiteContent = z.infer<typeof contentSchema>;
export type Entry = z.infer<typeof entrySchema>;

export function publicEntries(entries: Entry[], now = new Date()): Entry[] {
  return entries.filter(entry => entry.published && new Date(entry.publishedAt) <= now)
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}
export function normalizeSearch(value: string): string {
  return value.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ı/g, "i").replace(/\bbaskanligi\b/g, "baskanlik");
}
export function matchesQuery(textValue: string, query: string): boolean {
  const terms = normalizeSearch(query.slice(0, 120)).split(/\s+/).filter(Boolean);
  const normalized = normalizeSearch(textValue);
  return terms.every(term => normalized.includes(term));
}
export function entryHref(entry: Entry): string {
  const prefix = {haber:"/haberler",gundem:"/gundem",politika:"/politikalar",kisi:"/deneme-kadro/myk"};
  return `${prefix[entry.kind]}/${entry.slug}`;
}

const names = ["Adana","Adıyaman","Afyonkarahisar","Ağrı","Amasya","Ankara","Antalya","Artvin","Aydın","Balıkesir","Bilecik","Bingöl","Bitlis","Bolu","Burdur","Bursa","Çanakkale","Çankırı","Çorum","Denizli","Diyarbakır","Edirne","Elazığ","Erzincan","Erzurum","Eskişehir","Gaziantep","Giresun","Gümüşhane","Hakkâri","Hatay","Isparta","Mersin","İstanbul","İzmir","Kars","Kastamonu","Kayseri","Kırklareli","Kırşehir","Kocaeli","Konya","Kütahya","Malatya","Manisa","Kahramanmaraş","Mardin","Muğla","Muş","Nevşehir","Niğde","Ordu","Rize","Sakarya","Samsun","Siirt","Sinop","Sivas","Tekirdağ","Tokat","Trabzon","Tunceli","Şanlıurfa","Uşak","Van","Yozgat","Zonguldak","Aksaray","Bayburt","Karaman","Kırıkkale","Batman","Şırnak","Bartın","Ardahan","Iğdır","Yalova","Karabük","Kilis","Osmaniye","Düzce"];
export const provinces = names.map((name, index) => ({name, code: String(index + 1).padStart(2, "0"), slug: normalizeSearch(name).replaceAll(" ", "-")}));
