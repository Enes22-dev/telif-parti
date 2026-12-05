import {workspaceSchema} from "./workspace";
import {bannersSchema} from "./banners";
import {donationAccountsSchema} from "./donation";
import {contactOfficesSchema} from "./contact-offices";
import { z } from "zod";
import { safeTarget,safeMailto } from "./security";
export { publicUiDefaults,publicNavigationDefaults } from "./ui-defaults";

const id=z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/);
const text=z.string().trim().min(1).max(8000);
const blockBase={id};
export const cmsLinkTargets=["/","/parti-hakkinda","/parti-tuzugu","/parti-yolu","/genel-baskan","/politikalar","/deneme-kadro/myk","/teskilatlar","/haberler","/gundem","/makaleler","/basinda-biz","/iletisim","/katilin","/katilin/uyelik","/katilin/gonulluluk","/katilin/bagis","/belgeler","/arama","https://example.org/deneme-parti"] as const;
export const blockSchema=z.discriminatedUnion("type",[
  z.object({...blockBase,type:z.literal("heading"),text:text.max(160),level:z.enum(["h2","h3"])}).strict(),
  z.object({...blockBase,type:z.literal("paragraph"),text}).strict(),
  z.object({...blockBase,type:z.literal("list"),items:z.array(text.max(500)).min(1).max(15)}).strict(),
  z.object({...blockBase,type:z.literal("link"),label:text.max(100),href:z.string().max(300).refine(value=>safeTarget(value)&&cmsLinkTargets.some(target=>target===value),"Güvenli bir hedef seçin; mevcut sayfa veya resmî hesap olmalıdır.")}).strict()
]);
export const pageKeys=["anasayfa","parti-hakkinda","parti-tuzugu","parti-yolu","genel-baskan","politikalar","deneme-kadro","teskilatlar","haberler","gundem","makaleler","basinda-biz","iletisim","katilin","uyelik","gonulluluk","bagis","belgeler","arama"] as const;
export const publicUiKeys=["homeJoinEyebrow","homeJoinTitle","homeJoinLead","homeJoinButton","donation","donationInfo","donationDesc","articlesEmpty","pressEmpty","pressSourceLabel","heroPrevious","heroNext","heroSlide","homeAboutQuestion","homeAboutLead","homeAboutCta","contactEmailDomainInvalid","contactEmailDomainUnavailable","contactEmailChecking","aboutChairpersonLink","contactOfficeLabel","contactMapLink","brandMotto","homeSloganAlt","contactFormLabel","contactFormHeading","contactFormNote","contactFullName","contactPhone","contactProvince","contactDistrict","contactEmail","contactSubject","contactMessage","contactSend","contactSelectProvince","contactSelectDistrict","contactPhoneHint","contactPhoneStart","contactNotSent","homeSloganImage","socialExpand","socialCollapse","socialPlatformSelect","socialPreviewLabel","socialLatest","socialPreviewNote","socialVideo","socialImage","socialMore","socialConnectionPending","aboutChairperson","aboutChairpersonPhotoPending","aboutChairpersonDescriptionPending","districtSearch","districtSelection","districtSchematicNotice","districtSelectionHint","mapAccuracyNotice","provinceBoundary","districtBoundaryPending","districtMap","districtMapSelect","provinceMap","mapSelect","mapSource","mapLicense","archiveOlder","archiveFirst","archiveUnavailable","archiveInvalid","presidentX","previousNews","nextNews","provinceNews","preview","skip","social","instagram","follow","socialEmpty","socialNote","pause","resume","heroLabel","heroTitle","heroBody","heroCta","highlights","allNews","allCemNews","allDocuments","aboutLabel","policiesLabel","staffLabel","news","agenda","policy","staff","organizations","documents","pages","all","search","searchPlaceholder","clear","searchLimit","noResults","noEntries","back","backList","read","related","principles","principlesPending","membership","volunteer","membershipInfo","volunteerInfo","membershipDesc","volunteerDesc","email","sendEmail","emailPending","location","addressPending","active","inactive","unknown","provinceSearch","provinceNotice","mapPending","mapNote","districts","districtPending","presidentPending","geography","docPending","pdf","notFoundTitle","notFoundText","goHome","doSearch","home","footerText","joinLink","searchEmpty","detailPreview","office","searchResults","districtStatus","policyTopics","category"] as const;
const menuLink=z.object({label:text.max(100),href:z.string().refine(value=>cmsLinkTargets.some(target=>target===value))}).strict();
const menuItem=z.object({label:text.max(100),href:menuLink.shape.href.optional(),children:z.array(menuLink).min(1).max(8).optional()}).strict().refine(value=>Boolean(value.href)!==Boolean(value.children),"Menüde bağlantı veya açılır alt menü bulunmalıdır.");
export const navigationSchema=z.array(menuItem).min(1).max(10);
export const cmsPageSchema=z.object({key:z.enum(pageKeys),title:text.max(160),intro:text.max(500),blocks:z.array(blockSchema).max(30)}).strict().superRefine((value,ctx)=>{
  const ids=new Set<string>();value.blocks.forEach((block,index)=>{if(ids.has(block.id))ctx.addIssue({code:"custom",path:["blocks",index,"id"],message:"Bölüm kimlikleri tekrarlanamaz."});ids.add(block.id);});
  if(new TextEncoder().encode(JSON.stringify(value)).length>65536)ctx.addIssue({code:"custom",message:"Sayfa 64 KiB sınırını aşıyor."});
});
export const documentCategoriesSchema=z.array(z.object({id,label:text.max(100)}).strict()).min(1).max(30).superRefine((values,ctx)=>{
  if(new Set(values.map(v=>v.id)).size!==values.length||new Set(values.map(v=>v.label.toLocaleLowerCase("tr-TR"))).size!==values.length)ctx.addIssue({code:"custom",message:"Filtre kimlikleri ve adları benzersiz olmalıdır."});
});
export const siteSettingsSchema=z.object({workspace:workspaceSchema.optional(),banners:bannersSchema.optional(),donationAccounts:donationAccountsSchema.optional(),documentsEnabled:z.boolean().optional(),womenBranchEnabled:z.boolean().optional(),youthBranchEnabled:z.boolean().optional(),pages:z.array(cmsPageSchema).max(pageKeys.length),documentCategories:documentCategoriesSchema,brand:text.max(100).optional(),heroMediaId:z.string().uuid().nullable().optional(),ui:z.partialRecord(z.enum(publicUiKeys),text).optional(),navigation:navigationSchema.optional(),contact:z.object({email:z.string().max(254).refine(value=>safeMailto(value)!==null).nullable(),address:text.max(2000).nullable(),offices:contactOfficesSchema.optional()}).strict().optional()}).strict().superRefine((value,ctx)=>{
  if(new Set(value.pages.map(v=>v.key)).size!==value.pages.length)ctx.addIssue({code:"custom",message:"Sayfa bir kez tanımlanabilir."});
  if(new TextEncoder().encode(JSON.stringify(value)).length>(value.workspace?2097152:131072))ctx.addIssue({code:"custom",message:value.workspace?"Ayarlar 2 MiB sınırını aşıyor.":"Ayarlar 128 KiB sınırını aşıyor."});
});
export type CmsPage=z.infer<typeof cmsPageSchema>;
export type CmsBlock=z.infer<typeof blockSchema>;
export type SiteSettings=z.infer<typeof siteSettingsSchema>;
// Search the rendered text, never object keys, block ids or destination URLs.
export function visiblePageText(page:{title:string;intro:string;body:string[]},blocks?:CmsBlock[]){
  const body=blocks===undefined?page.body:blocks.flatMap(block=>block.type==="list"?block.items:block.type==="link"?[block.label]:[block.text]);
  return [page.title,page.intro,...body].join(" ");
}




