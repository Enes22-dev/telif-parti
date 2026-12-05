// Operator tool: moves local preview banners into the real media library and opens a
// publication request on behalf of the named admin. Nothing is published: a different
// central admin must approve it in "Yayın Onayı ve Geri Alma" (requester cannot self-approve).
import {readFile,writeFile,lstat,unlink} from 'node:fs/promises';
import {join,resolve,sep,isAbsolute} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
import {bannerStateSchema,IMAGE_SOURCE_MAX_BYTES,IMAGE_MAX_BYTES,BANNER_DESKTOP,BANNER_MOBILE,type Banner} from '@cem/core/banners';
import {siteSettingsSchema} from '@cem/core/cms';
import {createDatabase} from '@cem/db/client';
import {normalizeImage,mediaPath} from '@cem/db/media';
import {contentDigest} from '@cem/db/publication';

const ROLES=[['desktop',BANNER_DESKTOP],['mobile',BANNER_MOBILE]] as const;
/** Maps a preview banner image to a repo file; only static /images/*.webp sources are accepted. */
export function staticSource(publicRoot:string,url:string){const m=/^\/images\/([a-z0-9/-]+\.webp)$/.exec(url);if(!m||m[1].split('/').some(p=>!p))throw Error('Desteklenmeyen banner görsel kaynağı');const base=resolve(publicRoot,'images'),file=resolve(base,m[1]);if(!file.startsWith(base+sep))throw Error('Görsel yolu izin verilen dizinin dışında');return file;}
/** Pure checks before any write: preview state is valid and the live settings hold no banners yet. */
export function planImport(previewState:unknown,currentPayload:unknown){const state=bannerStateSchema.parse(previewState);if(!state.banners.length)throw Error('Aktarılacak banner yok');const current=siteSettingsSchema.parse(currentPayload);if(current.banners?.length)throw Error('Canlı ayarlarda banner zaten var; üzerine yazılmaz');return {banners:state.banners,current};}

async function readSource(file:string){const st=await lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size>IMAGE_SOURCE_MAX_BYTES)throw Error('Kaynak görsel geçersiz');return readFile(file);}

export async function importPreviewBanners({previewRoot,publicRoot,mediaRoot,requesterEmail}:{previewRoot:string;publicRoot:string;mediaRoot:string;requesterEmail:string}){
 for(const p of [previewRoot,publicRoot,mediaRoot])if(!isAbsolute(p))throw Error('Mutlak yol gerekli');
 const email=z.string().trim().email().max(254).parse(requesterEmail).toLowerCase();
 const db=createDatabase(),written:string[]=[];
 try{
  const requester=await db.adminAccount.findUnique({where:{email},select:{id:true,role:true,disabledAt:true,verifiedAt:true,totpConfirmedAt:true}});
  if(!requester||requester.role!=='ADMIN'||requester.disabledAt||!requester.verifiedAt||!requester.totpConfirmedAt)throw Error('İsteği açacak etkin, doğrulanmış ADMIN hesabı bulunamadı');
  const settingsRow=await db.siteSettings.findUniqueOrThrow({where:{scope:'central'}});
  const {banners,current}=planImport(JSON.parse(await readFile(join(previewRoot,'banners.json'),'utf8')),settingsRow.payload);
  if(await db.publicationRequest.count({where:{state:'PENDING',scope:'central',expiresAt:{gt:new Date()}}}))throw Error('Bekleyen bir onay isteği var; önce o sonuçlanmalı');
  // Normalize every image first so a bad source aborts before anything is stored.
  const prepared:{banner:Banner;role:'desktop'|'mobile';id:string;image:Awaited<ReturnType<typeof normalizeImage>>}[]=[];
  for(const banner of banners)for(const [role,size] of ROLES){const image=await normalizeImage(await readSource(staticSource(publicRoot,banner[role])),'image/webp',{role,mode:'crop',x:50,y:50,zoom:1});if(image.width!==size.width||image.height!==size.height||image.bytes.length>IMAGE_MAX_BYTES)throw Error('Görsel banner ölçüsüne getirilemedi');prepared.push({banner,role,id:randomUUID(),image});}
  for(const p of prepared){const path=await mediaPath(mediaRoot,p.id,'image');await writeFile(path,p.image.bytes,{flag:'wx',mode:0o600});written.push(path);}
  const next=siteSettingsSchema.parse({...current,banners:banners.map(b=>({...b,desktop:'/medya/'+prepared.find(p=>p.banner===b&&p.role==='desktop')!.id,mobile:'/medya/'+prepared.find(p=>p.banner===b&&p.role==='mobile')!.id}))});
  const requestId=await db.$transaction(async tx=>{
   const row=await tx.siteSettings.findUniqueOrThrow({where:{scope:'central'}});if(row.version!==settingsRow.version)throw Error('Ayarlar aktarım sırasında değişti');
   for(const p of prepared){await tx.media.create({data:{id:p.id,scope:'central',kind:'image',bytes:p.image.bytes.length,width:p.image.width,height:p.image.height,sha256:createHash('sha256').update(p.image.bytes).digest('hex'),uploadedBy:requester.id}});await tx.auditEvent.create({data:{actorId:'system:operator',scope:'central',action:'MEDIA_UPLOADED',recordId:p.id}});}
   const request=await tx.publicationRequest.create({data:{id:randomUUID(),scope:'central',expectedVersion:row.version,payload:next as object,sha256:contentDigest(next),createdBy:requester.id,expiresAt:new Date(Date.now()+86400000)}});
   await tx.auditEvent.create({data:{actorId:'system:operator',scope:'central',action:'PUBLICATION_APPROVAL_REQUESTED',recordId:request.id}});
   return request.id;
  },{isolationLevel:'Serializable'});
  return {requestId,banners:banners.length,media:prepared.length};
 }catch(error){for(const path of written)await unlink(path).catch(()=>{});throw error;}
 finally{await db.$disconnect();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [previewRoot,publicRoot,requesterEmail]=process.argv.slice(2);const mediaRoot=process.env.CEM_MEDIA_ROOT;
 if(!previewRoot||!publicRoot||!requesterEmail||!mediaRoot){console.error('Kullanım: CEM_MEDIA_ROOT=... DATABASE_URL=... tsx deploy/import-preview-banners.ts <önizleme-dizini> <apps/web/public> <isteği-açan-admin-e-postası>');process.exit(1);}
 importPreviewBanners({previewRoot:resolve(previewRoot),publicRoot:resolve(publicRoot),mediaRoot:resolve(mediaRoot),requesterEmail}).then(r=>console.log(`Onay isteği açıldı: ${r.banners} banner, ${r.media} görsel. İkinci bir merkez yönetici Yayın Onayı bölümünden onaylamalıdır.`),e=>{console.error('Aktarım yapılmadı:',e instanceof Error?e.message:'bilinmeyen hata');process.exitCode=1;});
}
