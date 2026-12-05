import {requireRecentFactor,requireScope,tokenDigest,panelPortal} from '@cem/auth';
import {convertVideo} from './video-processing';
import {workspaceImages,workspaceVideos,publicWorkspace} from "@cem/core/workspace";
import {processImage} from "./image-processing";
import {type BannerTransform} from "@cem/core/banners";
import { createHash, randomUUID } from "node:crypto";
import { lstat, writeFile, unlink, realpath,open } from "node:fs/promises";
import { constants } from "node:fs";
import { isAbsolute, join,resolve } from "node:path";
import { z } from "zod";
import type { PrismaClient } from "../generated/client";
import { authorize, type MutationContext } from "./repository";
import { entrySchema } from "@cem/core";
import { siteSettingsSchema } from "@cem/core/cms";
import { officeSchema } from "@cem/core/organisation";
import { RequestRejected } from "@cem/auth/http";
const mediaTitleSchema=z.string().trim().max(160).regex(/^[^\u0000-\u001f\u007f]*$/);
export class MediaInputRejected extends RequestRejected {constructor(){super(400);this.message="Image rejected";}}
export class MediaQuotaExceeded extends RequestRejected {constructor(){super(507);this.message="Media quota exceeded";}}

export const mediaLimit=2*1024*1024;
const scopeSchema=z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/);
const mediaIdSchema=z.string().uuid();
export async function normalizeImage(bytes:Buffer,mime:string,transform?:BannerTransform){try{const image=await processImage(bytes,mime,transform);return {...image,sha256:createHash("sha256").update(image.bytes).digest("hex")};}catch{throw new MediaInputRejected();}}

export class MediaInUse extends RequestRejected {constructor(){super(409);this.message="Media is still referenced";}}
export async function mediaPath(root:string,id:string,kind='image') {
  mediaIdSchema.parse(id);
  if(!isAbsolute(root))throw new Error("Absolute media root required");
  const directory=await lstat(root);
  if(!directory.isDirectory()||directory.isSymbolicLink())throw new Error("Media root rejected");
  const canonical=await realpath(root),expected=resolve(root);
  if((process.platform==="win32"?canonical.toLowerCase():canonical)!==(process.platform==="win32"?expected.toLowerCase():expected))throw new Error("Media root rejected");
  return join(root,`${id}.${kind==='video'?'mp4':'webp'}`);
}
export async function readStoredMedia(root:string,media:{id:string;bytes:number;sha256:string;kind?:string}){
    const path=await mediaPath(root,media.id,media.kind),stat=await lstat(path);
    if(!stat.isFile()||stat.isSymbolicLink())throw new Error("Stored image rejected");
    const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
    try{
      const current=await handle.stat();
      if(!current.isFile()||current.size!==media.bytes||current.size>(media.kind==='video'?50*1024*1024:mediaLimit))throw new Error("Stored image rejected");
      const bytes=await handle.readFile();
      if(bytes.length!==media.bytes||createHash("sha256").update(bytes).digest("hex")!==media.sha256)throw new Error("Stored image rejected");
      return bytes;
    }finally{await handle.close();}

}
export function createMediaRepository(db:PrismaClient,root:string) {
  return {async remove(context:MutationContext,scope:string,id:string){
    const now=new Date();scopeSchema.parse(scope);mediaIdSchema.parse(id);
    const stored=await db.$transaction(async tx=>{await authorize(tx,context,scope,'WRITE',now);return tx.media.findFirst({where:{id,scope}});});if(!stored)throw new RequestRejected(404);const path=await mediaPath(root,id,stored.kind);
    await db.$transaction(async tx=>{
      const actor=await authorize(tx,context,scope,"WRITE",now);if(process.env.CEM_PUBLICATION_GUARD==='true')requireRecentFactor(await tx.adminSession.findUniqueOrThrow({where:{tokenHash:tokenDigest(context.sessionToken)}}),now);
      if(scope==='central'){requireScope(actor.grants,scope,'READ');requireScope(actor.grants,scope,'PUBLISH');await tx.$executeRaw`SELECT set_config('cem.session_hash',${tokenDigest(context.sessionToken)},true)`;const url='/medya/'+id;const references=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "EditorialStory" WHERE "deletedAt" IS NULL AND (payload->'photo'->>'desktop'=${url} OR payload->'photo'->>'mobile'=${url} OR jsonb_path_exists(payload,'$.blocks[*] ? (@.videoSource == $url || @.photo.desktop == $url || @.photo.mobile == $url)',jsonb_build_object('url',${url}::text))) LIMIT 1`;if(references.length)throw new MediaInUse();}
      const media=await tx.media.findFirst({where:{id,scope}});if(!media)throw new RequestRejected(404);
      const content=await tx.content.findFirst({where:{scope,payload:{path:["mediaId"],equals:id}},select:{id:true}});
      const settings=await tx.siteSettings.findFirst({where:{scope,payload:{path:["heroMediaId"],equals:id}},select:{scope:true}});
      let bannerReferenced=false;const bannerSettings=await tx.siteSettings.findFirst({where:{scope},select:{payload:true}});const parsedBanners=siteSettingsSchema.safeParse(bannerSettings?.payload);if(parsedBanners.success)bannerReferenced=!!parsedBanners.data.banners?.some(b=>b.desktop===`/medya/${id}`||b.mobile===`/medya/${id}`);
      let officeReferenced=false;
      if(scope!=="central"){
        const province=await tx.province.findFirst({where:{code:scope.slice(3),OR:[{president:{path:["photoMediaId"],equals:id}},{president:{path:["bannerMediaId"],equals:id}}]},select:{code:true}});
        const district=await tx.district.findFirst({where:{provinceCode:scope.slice(3),OR:[{president:{path:["photoMediaId"],equals:id}},{president:{path:["bannerMediaId"],equals:id}}]},select:{id:true}});
        officeReferenced=!!province||!!district;
      }
      // Draft and inactive references also block deletion; reopening must retain assets.
      // The pre-188 workspace.stories copy is an archive (EditorialStory is the source; checked above), so it does not block.
      if(content||settings||officeReferenced||bannerReferenced||(parsedBanners.success&&parsedBanners.data.workspace&&(workspaceVideos({...parsedBanners.data.workspace,stories:[]}).includes('/medya/'+id)||workspaceImages({...parsedBanners.data.workspace,stories:[]}).some(p=>p.desktop===`/medya/${id}`||p.mobile===`/medya/${id}`))))throw new MediaInUse();
      const deleted=await tx.media.deleteMany({where:{id,scope}});if(deleted.count!==1)throw new RequestRejected(409);
      await tx.auditEvent.create({data:{actorId:actor.id,scope,action:"MEDIA_RECORD_DELETED",recordId:id}});
    },{isolationLevel:"Serializable"});
    try{await unlink(path);return {deleted:true,fileRemoved:true};}
    catch{return {deleted:true,fileRemoved:false};}
  },async published(id:string,now=new Date()) {
    mediaIdSchema.parse(id);
    const media=await db.media.findUnique({where:{id}});if(!media)return null;
    scopeSchema.parse(media.scope);
    let officeReferenced=false;
    if(media.scope!=="central"){
      const province=await db.province.findUnique({where:{code:media.scope.slice(3)},select:{active:true,siteReady:true,president:true}});
      if(!province?.active||!province.siteReady)return null;
      const office=officeSchema.safeParse(province.president);
      officeReferenced=office.success&&(office.data.photoMediaId===id||office.data.bannerMediaId===id);
      if(!officeReferenced){
        const districts=await db.district.findMany({where:{provinceCode:media.scope.slice(3),active:true,president:{path:["photoMediaId"],equals:id}}});
        officeReferenced=districts.some(district=>{const parsed=officeSchema.safeParse(district.president);return parsed.success&&parsed.data.photoMediaId===id;});
      }
    }
    if(media.scope==='central'&&media.gallery)return readStoredMedia(root,media);
    if(media.scope==='central'){const settings=siteSettingsSchema.safeParse((await db.siteSettings.findUnique({where:{scope:'central'}}))?.payload);if(settings.success&&settings.data.workspace){const {publishedEditorial}=await import('./editorial');const stories=await publishedEditorial(db,now);const workspace=publicWorkspace({...settings.data.workspace,stories},now);if(workspaceVideos(workspace).includes('/medya/'+id)||workspaceImages(workspace).some(p=>p.desktop==='/medya/'+id||p.mobile==='/medya/'+id))return readStoredMedia(root,media);}}
    const records=await db.content.findMany({where:{scope:media.scope,status:"PUBLISHED",publishedAt:{lte:now},payload:{path:["mediaId"],equals:id}}});
    const kinds={haber:"NEWS",gundem:"AGENDA",politika:"POLICY",kisi:"PERSON"};
    let referenced=officeReferenced||records.some(row=>{const parsed=entrySchema.safeParse(row.payload);return parsed.success&&parsed.data.mediaId===id&&parsed.data.published&&new Date(parsed.data.publishedAt)<=now&&kinds[parsed.data.kind]===row.kind;});
    if(!referenced){const settings=await db.siteSettings.findUnique({where:{scope:media.scope}});const parsed=siteSettingsSchema.safeParse(settings?.payload);referenced=parsed.success&&((parsed.data.workspace&&(workspaceVideos(publicWorkspace({...parsed.data.workspace,stories:[]},now)).includes('/medya/'+id)||workspaceImages(publicWorkspace({...parsed.data.workspace,stories:[]},now)).some(p=>p.desktop===`/medya/${id}`||p.mobile===`/medya/${id}`)))||parsed.data.heroMediaId===id||!!parsed.data.banners?.some(b=>b.active&&(b.desktop===`/medya/${id}`||b.mobile===`/medya/${id}`)));}
    if(!referenced)return null;
    return readStoredMedia(root,media);
  },async updateMeta(context:MutationContext,id:string,input:{title?:string;gallery?:boolean}){
    mediaIdSchema.parse(id);const title=input.title===undefined?undefined:mediaTitleSchema.parse(input.title)||null;
    return db.$transaction(async tx=>{const actor=await authorize(tx,context,'central','WRITE',new Date());requireScope(actor.grants,'central','PUBLISH');const media=await tx.media.findFirst({where:{id,scope:'central'}});if(!media)throw new RequestRejected(404);
      await tx.media.update({where:{id},data:{...(title!==undefined?{title}:{}),...(input.gallery!==undefined?{gallery:input.gallery}:{})}});
      await tx.auditEvent.create({data:{actorId:actor.id,scope:'central',action:input.gallery===undefined?'MEDIA_UPDATED':input.gallery?'MEDIA_GALLERY_ADDED':'MEDIA_GALLERY_REMOVED',recordId:id}});return {saved:true};},{isolationLevel:'Serializable'});
  },async galleryList(){return db.media.findMany({where:{scope:'central',gallery:true},select:{id:true,kind:true,title:true,createdAt:true},orderBy:{createdAt:'desc'},take:200});
  },async upload(context:MutationContext,scope:string,bytes:Buffer,mime:string,transform?:BannerTransform,meta:{title?:string;gallery?:boolean}={}) {
    const title=meta.title===undefined?null:mediaTitleSchema.parse(meta.title)||null;
    scopeSchema.parse(scope);
    await db.$transaction(tx=>authorize(tx,context,scope,"WRITE",new Date(),true),{isolationLevel:"Serializable"});
    const video=mime.startsWith('video/'),id=randomUUID(),path=await mediaPath(root,id,mime.startsWith('video/')?'video':'image');if(video&&transform)throw new MediaInputRejected();const raw=video?await convertVideo(bytes,mime,root):await normalizeImage(bytes,mime,transform);const image={...raw,sha256:createHash('sha256').update(raw.bytes).digest('hex')};
    await writeFile(path,image.bytes,{flag:"wx",mode:0o600});
    try {
      return await db.$transaction(async tx=>{
        const actor=await authorize(tx,context,scope,"WRITE",new Date(),true);
        // Serialize storage accounting for every uploader in this scope.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope}, 15))`;
        const usage=await tx.media.aggregate({where:{scope},_sum:{bytes:true},_count:{_all:true}});
        if((usage._sum.bytes??0)+image.bytes.length>512*1024*1024||usage._count._all>=2000)throw new MediaQuotaExceeded();
        // Gallery publication is an admin decision; other roles' flag is ignored.
        const gallery=!!meta.gallery&&scope==='central'&&panelPortal()==='management'&&actor.role==='ADMIN'&&actor.grants.some(g=>g.scope===scope&&g.permission==='PUBLISH');
        await tx.media.create({data:{id,scope,kind:video?'video':'image',duration:'duration' in image?Number(image.duration):null,bytes:image.bytes.length,width:image.width,height:image.height,sha256:image.sha256,uploadedBy:actor.id,title,gallery}});
        await tx.auditEvent.create({data:{actorId:actor.id,scope,action:"MEDIA_UPLOADED",recordId:id}});
        return {id,width:image.width,height:image.height,type:video?'video':'image'};
      },{isolationLevel:"Serializable"});
    }catch(error){await unlink(path);throw error;}
  }};
}


