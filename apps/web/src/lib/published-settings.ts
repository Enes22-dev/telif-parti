import type { SiteContent } from "@cem/core";
import { siteSettingsSchema,type CmsBlock } from "@cem/core/cms";
export function applyPublishedSettings(original:SiteContent,input:unknown){
  const settings=siteSettingsSchema.parse(input),content={...original,donationAccounts:settings.donationAccounts??original.donationAccounts,features:{...original.features,documents:settings.documentsEnabled??original.features.documents,womenBranch:settings.womenBranchEnabled??original.features.womenBranch,youthBranch:settings.youthBranchEnabled??original.features.youthBranch},brand:settings.brand??original.brand,ui:{...original.ui,...settings.ui},navigation:settings.navigation??original.navigation,contact:settings.contact??original.contact,pages:{...original.pages},documentCategories:settings.documentCategories.map(category=>category.label)},managedBlocks:Record<string,CmsBlock[]>={};
  for(const page of settings.pages){const key=page.key==="deneme-kadro"?"myk":page.key;content.pages[key]={title:page.title,intro:page.intro,body:original.pages[key]?.body??[]};managedBlocks[key]=page.blocks;}
  return {content,managedBlocks};
}
