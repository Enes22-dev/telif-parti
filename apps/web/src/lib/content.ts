import {readWorkspace,defaultWorkspace} from "@cem/db/workspace-store";
import {publicWorkspace,type Workspace} from "@cem/core/workspace";
import type {Banner} from "@cem/core/banners";
import {readBannerState} from "@cem/db/banner-store";
import "server-only";
import {documentVisibility} from "./document-visibility";
import { contentSchema, publicEntries } from "@cem/core";
import { entrySchema } from "@cem/core";
import { siteSettingsSchema,type CmsBlock } from "@cem/core/cms";
import { cache } from "react";
import { z } from "zod";
import { boundedJson } from "./bounded-json";
import { getInternalAdmin,InternalAdminError } from "./internal-admin";
import { applyPublishedSettings } from "./published-settings";
import previewData from "../content/preview.json";
import {matchesQuery,type Entry} from "@cem/core";
import {publicListSchema,publicLookupSchema,publicPageSchema,publicDetailSchema,publicPageSize,entrySearchText} from "@cem/core/public-content";

// Explicit design-preview source. DB/CMS publishing is a separate stage, never simulated.
export const getContent=cache(async function getContent() {
  const content = contentSchema.parse(previewData);
  const preview = process.env.CEM_CONTENT_MODE === "preview" || process.env.NODE_ENV === "development";
  const managedBlocks:Record<string,CmsBlock[]>={};
  let heroMediaId:string|null=null;let banners:Banner[]|undefined;let workspace:Workspace|undefined;
  if(preview){let banners=process.env.CEM_BANNER_PREVIEW_ROOT?(await readBannerState()).banners:undefined;let workspace=publicWorkspace(process.env.CEM_BANNER_PREVIEW_ROOT?(await readWorkspace()).workspace:defaultWorkspace());if(process.env.CEM_LOCAL_PUBLIC_BRIDGE==='true'){const response=await getInternalAdmin('/api/public/content');if(!response.ok)throw new Error('Published workspace unavailable');const value=z.object({entries:z.array(entrySchema).max(100),settings:siteSettingsSchema.nullable().optional()}).strict().parse(await boundedJson(response));if(value.settings?.workspace)workspace=publicWorkspace(value.settings.workspace);if(value.settings?.banners!==undefined)banners=value.settings.banners;}return { ...documentVisibility(applyWorkspace(content,workspace),managedBlocks),preview,entries:publicEntries(content.entries).filter(entry=>entry.kind!=="politika"),heroMediaId,banners,workspace};}
  let entries:typeof content.entries=[];
  if(process.env.CEM_CONTENT_ENDPOINT==="http://admin:3001/api/public/content"&&process.env.CEM_ADMIN_ORIGIN){
    try{
      const origin=new URL(process.env.CEM_ADMIN_ORIGIN);
      if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw new Error("Invalid source configuration");
      const response=await getInternalAdmin("/api/public/content",origin.origin);
      if(response.ok){const value=z.object({entries:z.array(entrySchema).max(100),settings:siteSettingsSchema.nullable().optional()}).strict().parse(await boundedJson(response));entries=publicEntries(value.entries).filter(entry=>entry.kind!=="politika");
        if(value.settings){const applied=applyPublishedSettings(content,value.settings);Object.assign(content,applied.content);Object.assign(managedBlocks,applied.managedBlocks);heroMediaId=value.settings.heroMediaId??null;banners=value.settings.banners;workspace=value.settings.workspace?publicWorkspace(value.settings.workspace):undefined;}
      }
    }catch{entries=[];}
  }
  if(workspace){delete managedBlocks["parti-hakkinda"];delete managedBlocks["genel-baskan"];}return { ...documentVisibility(applyWorkspace(content,workspace),managedBlocks),preview,entries,heroMediaId,banners,workspace};
});

export class PublicArchiveError extends Error {constructor(public readonly reason:"invalid"|"unavailable"){super("Public content unavailable");}}
export async function getPublicPage(input:unknown){
  const parsed=publicListSchema.safeParse(input);if(!parsed.success)throw new PublicArchiveError("invalid");const value=parsed.data;if(value.kind==="politika")return {entries:[] as Entry[],nextCursor:null};const content=await getContent();
  if(content.preview){
    const records=content.entries.map((entry,index)=>({id:`00000000-0000-4000-8000-${String(index+1).padStart(12,"0")}`,entry})).filter(row=>(!value.kind||row.entry.kind===value.kind)&&matchesQuery(entrySearchText(row.entry),value.q));
    if(value.scope!=="central")return {entries:[] as Entry[],nextCursor:null};
    const cursor=value.after?records.findIndex(row=>row.id===value.after):-1;if(value.after&&cursor<0)throw new PublicArchiveError("invalid");const start=cursor+1,visible=records.slice(start,start+publicPageSize);
    return {entries:visible.map(row=>row.entry),nextCursor:records.length>start+publicPageSize?visible.at(-1)!.id:null};
  }
  if(process.env.CEM_CONTENT_ENDPOINT!=="http://admin:3001/api/public/content")throw new PublicArchiveError("unavailable");
  try{
    const params=new URLSearchParams({scope:value.scope});if(value.kind)params.set("kind",value.kind);if(value.q)params.set("q",value.q);if(value.after)params.set("after",value.after);
    const response=await getInternalAdmin(`/api/public/entries?${params}`);const result=publicPageSchema.parse(await boundedJson(response));
    if(result.entries.some(entry=>value.kind&&entry.kind!==value.kind))throw new Error("Invalid result");return {...result,entries:publicEntries(result.entries).filter(entry=>entry.kind!=="politika")};
  }catch(error){throw new PublicArchiveError(error instanceof InternalAdminError&&[400,409].includes(error.status)?"invalid":"unavailable");}
}
export async function getPublishedEntry(input:unknown){
  const parsed=publicLookupSchema.safeParse(input);if(!parsed.success)return null;const value=parsed.data;if(value.kind==="politika")return null;const content=await getContent();
  if(content.preview)return value.scope==="central"?content.entries.find(entry=>entry.kind===value.kind&&entry.slug===value.slug)??null:null;
  if(process.env.CEM_CONTENT_ENDPOINT!=="http://admin:3001/api/public/content")throw new PublicArchiveError("unavailable");
  try{
    const response=await getInternalAdmin(`/api/public/entry?${new URLSearchParams(value)}`);if(response.status===404)return null;
    const {entry}=publicDetailSchema.parse(await boundedJson(response));if(entry.kind!==value.kind||entry.slug!==value.slug||!publicEntries([entry]).length)throw new Error("Invalid result");return entry;
  }catch{throw new PublicArchiveError("unavailable");}
}

function applyWorkspace(content:ReturnType<typeof contentSchema.parse>,w:Workspace|undefined){if(!w)return content;return {...content,brand:w.settings.brand,pages:{...content.pages,"parti-hakkinda":{title:w.pages.about.title,intro:w.pages.about.intro,body:w.pages.about.blocks.map(b=>b.text)},"genel-baskan":{title:w.pages.chair.title,intro:w.pages.chair.intro,body:w.pages.chair.blocks.map(b=>b.text)}},ui:{...content.ui,homeJoinTitle:w.home.title,homeJoinLead:w.home.lead,homeJoinButton:w.home.joinLabel,volunteer:w.home.volunteerLabel,donation:w.home.donationLabel},donationAccounts:w.settings.donationAccounts,features:{...content.features,documents:w.settings.documentsEnabled,womenBranch:w.branches.women.active,youthBranch:w.branches.youth.active},contact:{...content.contact,offices:w.contact},navigation:content.navigation.map(item=>({...item,...(item.children?{children:item.children.map(child=>child.href==="/parti-tuzugu"&&w.pdfs.statute?{...child,href:w.pdfs.statute}:child.href==="/parti-yolu"&&w.pdfs.road?{...child,href:w.pdfs.road}:child)}:{})}))};}
