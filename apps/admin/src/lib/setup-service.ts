import {sanitizeEditorHtml} from "@cem/db/editor-sanitizer";
import {geographicDistrict} from "@cem/core/district-directory";
import type {Workspace} from "@cem/core/workspace";
import {decryptParticipation,maskParticipation} from "@cem/db/private-records";
import {publicWorkspace} from "@cem/core/workspace";
import {sanitizePdf} from "@cem/db/workspace-pdf";
import {readFile,lstat} from "node:fs/promises";
import {createHash,createHmac} from "node:crypto";
import {documentFilePath} from "@cem/db/document-files";
import {bannerTransformSchema} from "@cem/core/banners";
import "server-only";
import { decryptAuditAddress,panelPortal,AccessDenied,ReauthenticationRequired, hashPassword, requirePublicAuth, newToken, signIn, sessionCookie, sessionEnabled, tokenDigest, requireScope } from "@cem/auth";
import { provinces } from "@cem/core";
import { officeSchema,emptyOffice,organisationSchema } from "@cem/core/organisation";
import { siteSettingsSchema } from "@cem/core/cms";
import { createSetupHandler, setupSchemas,cmsFailureStatus,cmsFailureBody } from "@cem/auth/http";
import { proxySourceKey } from "@cem/auth/proxy";
import { securityEvent } from "@cem/auth/security-log";
import { strictJsonParse } from "@cem/core/security";
import { createRedisRateService } from "@cem/auth/redis";
import { createDatabase } from "@cem/db/client";
import { acceptInvitation, beginEnrollment, finishEnrollment, createAuthStore, revokeSession, revokeAllSessions, createContentRepository, createSettingsRepository, createOrganisationRepository,createDistrictRepository } from "@cem/db/repository";
import { cookies, headers as requestHeaders } from "next/headers";
import { RequestRejected, readSetupRequest } from "@cem/auth/http";
import { ZodError } from "zod";
import { createMediaRepository,readStoredMedia } from "@cem/db/media";
import { authorize } from "@cem/db/repository";
import { createMediaUploadHandler } from "@cem/auth/media-http";
import { provinceDirectorySchema } from "@cem/core/organisation";
import { searchOrganisations } from "@cem/core/organisation";
import { createWorkloadGate } from "@cem/auth/workload";
import { createDocumentRepository } from "@cem/db/documents";
import { fileLibraryParams } from "@cem/core/file-library";
import { createFileLibraryRepository } from "@cem/db/file-library";
import { createPublicContentRepository } from "@cem/db/public-content";
import { publicQueryParams } from "@cem/core/public-content";
import { createManagementRepository } from "@cem/db/management";
import { createDocumentUploadHandler,createDocumentReviewHandler } from "@cem/auth/document-http";
import { createDocumentFileRepository } from "@cem/db/document-files";
import { mediaScopeSchema } from "@cem/core/media";
import { z } from "zod";
const organisationSearchGate=createWorkloadGate(2);
const publicArchiveGate=createWorkloadGate(2);
export async function publicArchive(request:Request,detail=false){
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  let input;try{input=publicQueryParams(new URL(request.url).searchParams,detail);}catch{return Response.json({error:"Request rejected"},{status:400,headers});}
  try{
    if(!setupConfigured())throw new Error("Unavailable");providers??=initialize();
    const repository=createPublicContentRepository(providers.db);const managed=(await publishedCentralSettings())?.workspace;
    if(detail){if(managed&&(input as {kind?:string}).kind==="kisi")return new Response(null,{status:404,headers});const entry=await publicArchiveGate(()=>repository.detail(input));return entry?Response.json({entry},{headers}):new Response(null,{status:404,headers});}
    const page=await publicArchiveGate(()=>repository.list(input));return Response.json({...page,entries:managed?page.entries.filter(e=>e.kind!=="kisi"):page.entries},{headers});
  }catch(error){return Response.json({error:"Content unavailable"},{status:error instanceof RequestRejected?error.status:503,headers});}
}
export async function managementDocumentFiles(input:unknown={}){
  const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,"central","READ");
  const token=(await cookies()).get("__Host-cem-admin")?.value??"";
  return createFileLibraryRepository(providers!.db).documents(token,input);
}
export const documentUpload=createDocumentUploadHandler({
  adminOrigin:process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid",
  ready:()=>setupConfigured()&&!!process.env.CEM_DOCUMENT_ROOT,
  async authorize(request){
    const rateContext=await authenticationContext(request);
    if(!await rateContext.limiter.consume(`documents:source:${rateContext.sourceKey}`,10,3600))throw new RequestRejected(429);
    const store=await cookies(),context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    await providers!.db.$transaction(tx=>authorize(tx,context,"central","WRITE",new Date()),{isolationLevel:"Serializable"});
    return (bytes,mime)=>createDocumentFileRepository(providers!.db,process.env.CEM_DOCUMENT_ROOT!).upload(context,bytes,mime);
  }
});
export async function documentFilesLibrary(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  try{let input;try{input=fileLibraryParams(new URL(request.url).searchParams,true);}catch{throw new RequestRejected(400);}return Response.json(await managementDocumentFiles(input),{headers});}
  catch(error){return Response.json({error:"Belge dosyaları alınamadı."},{status:error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:503,headers});}
}
export async function documentFileRemove(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  try{
    if(!setupConfigured()||!process.env.CEM_DOCUMENT_ROOT)throw new Error("Unavailable");
    proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);
    const input=z.object({id:z.string().uuid()}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!));
    const store=await cookies();providers??=initialize();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    return Response.json(await createDocumentFileRepository(providers.db,process.env.CEM_DOCUMENT_ROOT).remove(context,input.id),{headers});
  }catch(error){return Response.json({error:"Belge dosyası silinemedi."},{status:error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:error instanceof ZodError?400:503,headers});}
}
export async function documentFileReject(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
  try{
    if(!setupConfigured())throw new Error("Unavailable");
    proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);
    const input=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!);
    const store=await cookies();providers??=initialize();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    return Response.json(await createDocumentFileRepository(providers.db,process.env.CEM_DOCUMENT_ROOT??"").reject(context,input),{headers});
  }catch(error){return Response.json(cmsFailureBody(error,"Belge dosyası reddedilemedi."),{status:cmsFailureStatus(error),headers:{...headers,...(error instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}
}
export async function managementMedia(scope:string,after?:string){
  mediaScopeSchema.parse(scope);
  const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,scope,"READ");
  const token=(await cookies()).get("__Host-cem-admin")?.value??"";
  return createFileLibraryRepository(providers!.db).media(token,{scope,after});
}
export async function mediaLibrary(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
  try{
    let input;try{input=fileLibraryParams(new URL(request.url).searchParams);}catch{throw new RequestRejected(400);}
    return Response.json(await managementMedia(input.scope,input.after),{headers});
  }catch(error){return Response.json({error:"Görsel listesi alınamadı."},{status:error instanceof RequestRejected?error.status:error instanceof ZodError?400:error instanceof AccessDenied?403:503,headers});}
}
export async function privateMedia(id:string){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  try{
    if(!z.string().uuid().safeParse(id).success)return new Response(null,{status:404,headers});
    const account=await currentPanelAccount();if(!account)throw new AccessDenied();
    if(!process.env.CEM_MEDIA_ROOT)throw new Error("Unavailable");
    const media=await providers!.db.media.findUnique({where:{id}});if(!media)return new Response(null,{status:404,headers});
    requireScope(account.grants,media.scope,"READ");if(panelPortal()==='author'&&media.uploadedBy!==account.id)throw new AccessDenied();
    const bytes=await readStoredMedia(process.env.CEM_MEDIA_ROOT,media);
    return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":media.kind==='video'?'video/mp4':'image/webp'}});
  }catch(error){return new Response(null,{status:error instanceof AccessDenied?403:503,headers});}
}
export async function mediaMeta(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  try{
    if(!setupConfigured()||!process.env.CEM_MEDIA_ROOT)throw new Error("Unavailable");
    const rate=await authenticationContext(request);if(!await rate.limiter.consume('media-meta:'+rate.sourceKey,60,300))throw new RequestRejected(429);
    const input=z.object({id:z.string().uuid(),title:z.string().max(160).optional(),gallery:z.boolean().optional()}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!));
    const store=await cookies();providers??=initialize();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    return Response.json(await createMediaRepository(providers.db,process.env.CEM_MEDIA_ROOT).updateMeta(context,input.id,{title:input.title,gallery:input.gallery}),{headers});
  }catch(error){if(!(error instanceof RequestRejected||error instanceof AccessDenied||error instanceof ZodError))console.error(JSON.stringify({type:"error",route:"/api/media/meta",name:(error as Error)?.constructor?.name??"unknown",code:(error as {code?:string})?.code??null,message:String((error as Error)?.message??"").slice(0,160)}));return Response.json({error:"Medya bilgisi güncellenemedi."},{status:error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:error instanceof ZodError?400:503,headers});}
}
// Labels of where each central media item is used (admin media screen). Stories are read with the admin session.
export async function managementMediaUsage(settings:unknown){const {mediaUsage}=await import('@cem/core/media-usage');const {editorialList}=await import('@cem/db/editorial');const token=(await cookies()).get('__Host-cem-admin')?.value??'';let stories:unknown[]=[];try{stories=(await editorialList(providers!.db,token)).records.map(r=>r.story);}catch{}return mediaUsage(settings,stories);}
export async function publicGallery(){
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  try{if(!setupConfigured()||!process.env.CEM_MEDIA_ROOT)throw new Error("Unavailable");providers??=initialize();const rows=await createMediaRepository(providers.db,process.env.CEM_MEDIA_ROOT).galleryList();return Response.json({items:rows.map(r=>({id:r.id,type:r.kind==='video'?'video':'image',title:r.title??'',publishedAt:r.createdAt.toISOString()}))},{headers});}
  catch{return Response.json({items:[]},{status:503,headers});}
}
export async function mediaRemove(request:Request){
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  try{
    if(!setupConfigured()||!process.env.CEM_MEDIA_ROOT)throw new Error("Unavailable");
    proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);
    const input=z.object({id:z.string().uuid(),scope:z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/)}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!));
    const store=await cookies();providers??=initialize();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    return Response.json(await createMediaRepository(providers.db,process.env.CEM_MEDIA_ROOT).remove(context,input.scope,input.id),{headers});
  }catch(error){return Response.json({error:"Görsel silinemedi. Kullanımdaki görseller önce bağlı kayıtlardan kaldırılmalıdır."},{status:error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:error instanceof ZodError?400:503,headers});}
}

export async function publicOrganisationSearch(request:Request){
  const headers={"Cache-Control":"no-store"},params=new URL(request.url).searchParams;
  if([...params.keys()].some(key=>key!=="q")||params.getAll("q").length!==1||(params.get("q")??"").length>120)return new Response(null,{status:400,headers});
  const query=params.get("q")??"";if(!query.trim())return Response.json([],{headers});
  try{
    if(!setupConfigured())throw new Error("Unavailable");providers??=initialize();
    const managed=(await publishedCentralSettings())?.workspace;if(managed)return Response.json(searchOrganisations(provinces.flatMap(p=>{const org=managedOrganisation(managed,p.code);return org?[org]:[];}),query),{headers});
    const rows=await organisationSearchGate(()=>providers!.db.province.findMany({where:{active:true,siteReady:true},include:{districts:{where:{active:true},take:100,orderBy:{name:"asc"}}},take:81,orderBy:{code:"asc"}}));
    const values=rows.flatMap(row=>{const parsed=organisationSchema.safeParse({provinceCode:row.code,active:true,office:row.president??emptyOffice,districts:row.districts.map(district=>({slug:district.slug,name:district.name,active:true,office:district.president??emptyOffice}))});return parsed.success?[parsed.data]:[];});
    return Response.json(searchOrganisations(values,query),{headers});
  }catch{return new Response(null,{status:503,headers});}
}

export async function publicProvinceDirectory(){
  const headers={"Cache-Control":"no-store"};
  try{
    if(!setupConfigured())throw new Error("Unavailable");providers??=initialize();
    const managed=(await publishedCentralSettings())?.workspace;if(managed)return Response.json(provinces.map(p=>({code:p.code,active:managed.offices.some(o=>o.key===p.code),siteReady:false})),{headers});
    const rows=await providers.db.province.findMany({select:{code:true,active:true,siteReady:true},orderBy:{code:"asc"}});
    return Response.json(provinceDirectorySchema.parse(rows),{headers});
  }catch{return new Response(null,{status:503,headers});}
}
export async function publicProvinceNews(code:string){
  const headers={"Cache-Control":"no-store"};
  if(!provinces.some(province=>province.code===code))return new Response(null,{status:404,headers});
  try{
    if(!setupConfigured())throw new Error("Unavailable");providers??=initialize();
    const managed=(await publishedCentralSettings())?.workspace;if(managed&&!managed.offices.some(o=>o.key===code))return Response.json({entries:[]},{headers});
    return Response.json({entries:(await createContentRepository(providers.db).published(`il:${code}`)).filter(entry=>entry.kind==="haber")},{headers});
  }catch{return new Response(null,{status:503,headers});}
}

export async function publicOrganisation(code:string){
  const headers={"Cache-Control":"no-store"};
  if(!provinces.some(province=>province.code===code))return new Response(null,{status:404,headers});
  try{
    if(!setupConfigured())throw new Error("Unavailable");providers??=initialize();
    const managed=(await publishedCentralSettings())?.workspace;if(managed){const value=managedOrganisation(managed,code);return value?Response.json(value,{headers}):new Response(null,{status:404,headers});}
    const row=await providers.db.province.findUnique({where:{code},include:{districts:{where:{active:true},orderBy:{name:"asc"},take:100}}});
    if(!row?.active||!row.siteReady)return new Response(null,{status:404,headers});
    const value=organisationSchema.parse({provinceCode:code,active:true,office:officeSchema.parse(row.president??emptyOffice),districts:row.districts.map(district=>({slug:district.slug,name:district.name,active:true,office:officeSchema.parse(district.president??emptyOffice)}))});
    return Response.json(value,{headers});
  }catch{return new Response(null,{status:503,headers});}
}

export async function publicMedia(id:string){
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  try{
    if(!setupConfigured()||!process.env.CEM_MEDIA_ROOT)throw new Error("Unavailable");providers??=initialize();
    const bytes=await createMediaRepository(providers.db,process.env.CEM_MEDIA_ROOT).published(id);
    if(!bytes)return new Response(null,{status:404,headers});const meta=await providers.db.media.findUnique({where:{id}});
    return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":meta?.kind==='video'?'video/mp4':'image/webp'}});
  }catch{return new Response(null,{status:503,headers});}
}

export const mediaUpload=createMediaUploadHandler({
  adminOrigin:process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid",
  ready:()=>setupConfigured()&&!!process.env.CEM_MEDIA_ROOT,
  async authorize(request,scope){
    const rateContext=await authenticationContext(request);
    if(!await rateContext.limiter.consume(`media:source:${rateContext.sourceKey}`,20,3600))throw new RequestRejected(429);
    const store=await cookies();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    await providers!.db.$transaction(tx=>authorize(tx,context,scope,"WRITE",new Date(),true),{isolationLevel:"Serializable"});
    const raw=request.headers.get("x-cem-image-transform");if(raw&&raw.length>512)throw new RequestRejected(400);const transform=raw?bannerTransformSchema.parse(strictJsonParse(raw)):undefined;const rawTitle=request.headers.get("x-cem-title");if(rawTitle&&rawTitle.length>1024)throw new RequestRejected(400);let title:string|undefined;try{title=rawTitle===null?undefined:decodeURIComponent(rawTitle);}catch{throw new RequestRejected(400);}const gallery=request.headers.get("x-cem-gallery")==="true";return (bytes,mime)=>createMediaRepository(providers!.db,process.env.CEM_MEDIA_ROOT!).upload(context,scope,bytes,mime,transform,{title,gallery});
  }
});
export function setupConfigured():boolean {
  return process.env.CEM_ADMIN_AUTH_ENABLED==="true"&&!!process.env.DATABASE_URL&&!!process.env.REDIS_URL&&!!process.env.CEM_PROXY_KEY&&!!process.env.CEM_TOTP_ENCRYPTION_KEY&&!!process.env.CEM_ADMIN_ORIGIN;
}
let providers:ReturnType<typeof initialize>|undefined;
function initialize(){
  const db=createDatabase(),redis=createRedisRateService(process.env.REDIS_URL!,process.env.CEM_DB_TRANSPORT,process.env.NODE_ENV==="production");
  const timer=setInterval(()=>void import('@cem/db/panel-notices').then(m=>m.deliverPanelNotices(db)).catch(()=>{}),60000);timer.unref();
  return {db,redis,dummyHash:hashPassword(newToken()),connected:undefined as Promise<void>|undefined};
}
async function authenticationContext(request:Request){
  if(!setupConfigured())throw new Error("Service unavailable");
  const sourceKey=proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);
  providers??=initialize();
  if(!providers.connected)providers.connected=providers.redis.connect().catch(error=>{providers?.redis.close();if(providers)providers.connected=undefined;throw error;});
  await providers.connected;
  return {origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,sourceKey,sourceIp:request.headers.get('x-cem-client-ip')??undefined,auditKey:process.env.CEM_AUDIT_ENCRYPTION_KEY,deviceKey:createHash('sha256').update((request.headers.get('user-agent')??'').slice(0,1024)).digest('hex'),accessEmail:request.headers.get('x-cem-access-email')??undefined,limiter:providers.redis.limiter};
}
function eventSource(request:Request):string|null{try{return proxySourceKey(request.headers,process.env.CEM_PROXY_KEY??"");}catch{return null;}}
export async function authenticationHandler(operation:"login"|"logout"|"logout-all",request:Request){
  const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
  try{
    const body=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid");
    if(operation==='login'){const email=z.object({email:z.string().email().max(254)}).passthrough().safeParse(body);if(email.success)(request as Request&{cemEmail?:string}).cemEmail=email.data.email.toLowerCase();}
    const context=await authenticationContext(request),store=await cookies();
    if(operation==="login"){
      const knownDevice=store.get('__Host-cem-device')?.value??'',deviceToken=/^[A-Za-z0-9_-]{43}$/.test(knownDevice)?knownDevice:newToken();context.deviceKey=createHmac('sha256',process.env.CEM_PROXY_KEY!).update('cem:device:'+deviceToken+':'+context.deviceKey).digest('hex');
      const result=await signIn(body,context,createAuthStore(providers!.db),context.limiter,process.env.CEM_TOTP_ENCRYPTION_KEY!,await providers!.dummyHash);
      const issued=await providers!.db.adminSession.findUniqueOrThrow({where:{tokenHash:tokenDigest(result.token)},include:{account:true}});const prior=await providers!.db.adminSession.findFirst({where:{accountId:issued.accountId,tokenHash:{not:issued.tokenHash},sourceHash:issued.sourceHash,deviceHash:issued.deviceHash}});if(!prior){const {queueNotice}=await import('@cem/db/panel-notices');await queueNotice(providers!.db,issued.accountId,'Yeni cihazdan giriş','Hesabınıza yeni bir bağlantı veya cihazdan giriş yapıldı. Size ait değilse aktif oturumlarınızı kapatın ve sistem yöneticisine bildirin.',context.sourceKey+':'+context.deviceKey+':'+Math.floor(Date.now()/86400000));}void import('@cem/db/panel-notices').then(m=>m.deliverPanelNotices(providers!.db)).catch(()=>{});
      store.set('__Host-cem-device',deviceToken,{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:30*86400});const options=sessionCookie(true);store.set(options.name,result.token,options);
      store.set("__Host-cem-csrf",result.csrf,{secure:true,httpOnly:false,sameSite:"strict",path:"/",maxAge:options.maxAge});
      return Response.json({authenticated:true},{headers});
    }
    if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==0)throw new RequestRejected(400);
    const mutation={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:context.origin,adminOrigin:context.adminOrigin,csrf:request.headers.get("x-cem-csrf")};
    if(operation==="logout-all"){await revokeAllSessions(providers!.db,mutation);securityEvent("SESSIONS_REVOKED",{route:"/api/auth/logout-all",status:200,source:context.sourceKey});}
    else await revokeSession(providers!.db,{accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:context.origin,adminOrigin:context.adminOrigin,csrf:request.headers.get("x-cem-csrf")});
    store.set("__Host-cem-admin","",{...sessionCookie(true),maxAge:0});store.set("__Host-cem-csrf","",{secure:true,httpOnly:false,sameSite:"strict",path:"/",maxAge:0});
    return Response.json({authenticated:false},{headers});
  }catch(error){if(operation==='login'&&providers){try{const bodyForAlert=(request as Request&{cemEmail?:string}).cemEmail;if(bodyForAlert){const account=await providers.db.adminAccount.findUnique({where:{email:bodyForAlert}});if(account&&!account.disabledAt){const {queueNotice}=await import('@cem/db/panel-notices');await queueNotice(providers.db,account.id,'Başarısız giriş uyarısı','Hesabınız için başarısız bir giriş denemesi algılandı. İşlem kaydını kontrol edin.',String(Math.floor(Date.now()/900000)));}}}catch{}}const status=!setupConfigured()?503:error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:503;if(status===503)console.error(JSON.stringify({type:'security',event:'AUTH_SERVICE_UNAVAILABLE',reason:error instanceof Error&&['Invalid rate policy','Rate service unavailable','Redis requires TLS or the private Compose service'].includes(error.message)?error.message:'unknown',code:error&&typeof error==='object'&&'code' in error&&/^(?:P[0-9]{4}|[0-9A-Z]{5})$/.test(String(error.code))?String(error.code):'unknown',name:error instanceof Error&&/^[A-Za-z]{1,40}$/.test(error.name)?error.name:'unknown'}));if(status!==503)securityEvent(operation==="login"?"AUTH_REJECTED":"LOGOUT_REJECTED",{route:"/api/auth/"+operation,status,source:eventSource(request)});return Response.json({error:"İşlem tamamlanamadı. Bilgilerinizi veya servis durumunu kontrol edin."},{status,headers});}
}
export async function cmsMutation(operation:"content"|"settings"|"organisation"|"document"|"district",request:Request){
  const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
  try{
    if(!setupConfigured())throw new Error("Service unavailable");
    proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);
    const input=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!,operation==="settings"?2097152:65536);
    const store=await cookies();providers??=initialize();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    const repository=operation==="content"?createContentRepository(providers.db):operation==="settings"?createSettingsRepository(providers.db):operation==="document"?createDocumentRepository(providers.db):operation==="district"?createDistrictRepository(providers.db):createOrganisationRepository(providers.db);
    const result=await repository.save(context,input);if(operation==='settings'){const {notifyAdministrators}=await import('@cem/db/panel-notices');await notifyAdministrators(providers.db,'settings:'+JSON.stringify(result));}return Response.json(result,{headers});
  }catch(error){const status=cmsFailureStatus(error);if(status===403||status===429)securityEvent("MUTATION_REJECTED",{route:"/api/cms/"+operation,status,source:eventSource(request)});return Response.json(cmsFailureBody(error,"İşlem tamamlanamadı. Yetki, kayıt sürümü ve servis durumunu kontrol edin."),{status,headers:{...headers,...(error instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}
}
export async function currentPanelAccount(touch=true){
  if(!setupConfigured())return null;
  try{
    proxySourceKey(await requestHeaders(),process.env.CEM_PROXY_KEY!);
    const token=(await cookies()).get("__Host-cem-admin")?.value;if(!token)return null;
    providers??=initialize();
    const session=await providers.db.adminSession.findUnique({where:{tokenHash:tokenDigest(token)},include:{account:{include:{grants:true}}}});
    if(!session||!sessionEnabled(session,session.account,new Date())||(process.env.CEM_ACCESS_REQUIRED==='true'&&(await requestHeaders()).get('x-cem-access-email')!==session.account.email))return null;
    const now=new Date();if(touch&&+now-+session.lastSeenAt>60000)await providers.db.adminSession.updateMany({where:{tokenHash:session.tokenHash,revokedAt:null},data:{lastSeenAt:now}});
    return {id:session.account.id,role:session.account.role,grants:session.account.grants.map(grant=>({scope:grant.scope,permission:grant.permission}))};
  }catch{return null;}
}
export async function managementEntries(input:unknown){
  if(!await currentAdministrator())throw new AccessDenied();
  const token=(await cookies()).get("__Host-cem-admin")?.value??"";
  return createManagementRepository(providers!.db).contents(token,input);
}
export async function managementDocuments(input:unknown){
  if(!await currentAdministrator())throw new AccessDenied();
  const token=(await cookies()).get("__Host-cem-admin")?.value??"";
  return createManagementRepository(providers!.db).documents(token,input);
}
export async function publishedCentralEntries(){
  if(!setupConfigured())throw new Error("Service unavailable");providers??=initialize();
  const rows=await createContentRepository(providers.db).published("central");return (await publishedCentralSettings())?.workspace?rows.filter(e=>e.kind!=="kisi"):rows;
}
export async function managementSettings(scope:string){
  const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,scope,"READ");
  const row=await providers!.db.siteSettings.findUnique({where:{scope}});
  return row?{settings:siteSettingsSchema.parse(row.payload),version:row.version}:{settings:{pages:[],documentCategories:[{id:"tuzuk",label:"Tüzük ve Yönetmelikler"},{id:"aciklamalar",label:"Açıklamalar"},{id:"raporlar",label:"Raporlar"},{id:"diger",label:"Diğer"}]},version:0};
}
export async function publishedCentralSettings(){
  if(!setupConfigured())throw new Error("Service unavailable");providers??=initialize();
  const row=await providers.db.siteSettings.findUnique({where:{scope:"central"}});
  if(!row)return null;const settings=siteSettingsSchema.parse(row.payload);const {publishedEditorial}=await import('@cem/db/editorial');return {...settings,...(settings.workspace?{workspace:publicWorkspace({...settings.workspace,stories:await publishedEditorial(providers.db)})}:{})};
}
export async function managementOrganisations(){
  const account=await currentAdministrator();if(!account)throw new AccessDenied();
  const codes=account.grants.filter(grant=>grant.permission==="READ"&&grant.scope.startsWith("il:")&&provinces.some(province=>province.code===grant.scope.slice(3))).map(grant=>grant.scope.slice(3));
  const rows=await providers!.db.province.findMany({where:{code:{in:codes}},include:{districts:{orderBy:{name:"asc"},take:100}},orderBy:{code:"asc"}});
  return rows.map(row=>({code:row.code,name:row.name,active:row.active,version:row.version,office:officeSchema.parse(row.president??emptyOffice),districts:row.districts.map(district=>({slug:district.slug,name:district.name,active:district.active,version:district.version,office:officeSchema.parse(district.president??emptyOffice)})),canSave:account.grants.some(grant=>grant.scope===`il:${row.code}`&&grant.permission==="WRITE")&&account.grants.some(grant=>grant.scope===`il:${row.code}`&&grant.permission==="PUBLISH")}));
}
export const setupHandler=createSetupHandler({adminOrigin:process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid",ready:setupConfigured,async execute(operation,input,request){
  const context=await authenticationContext(request);
  if(operation==="invitation"){
    const data=setupSchemas.invitation.parse(input);
    // Apply the public gate before expensive password hashing; repository rechecks it.
    await requirePublicAuth(context,data.token);
    return acceptInvitation(providers!.db,context,data.token,await hashPassword(data.password));
  }
  if(operation==="begin"){const data=setupSchemas.begin.parse(input);return beginEnrollment(providers!.db,context,data.token,process.env.CEM_TOTP_ENCRYPTION_KEY!);}
  const data=setupSchemas.finish.parse(input);return finishEnrollment(providers!.db,context,data.token,data.otp,process.env.CEM_TOTP_ENCRYPTION_KEY!);
}});



export const documentFileReview=createDocumentReviewHandler({
  adminOrigin:process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid",
  ready:()=>setupConfigured()&&!!process.env.CEM_DOCUMENT_ROOT,
  async download(request,input){
    const rateContext=await authenticationContext(request);
    if(!await rateContext.limiter.consume(`documents:review:${rateContext.sourceKey}`,10,3600))throw new RequestRejected(429);
    const store=await cookies();
    const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};
    return createDocumentFileRepository(providers!.db,process.env.CEM_DOCUMENT_ROOT!).review(context,input);
  }
});

export async function managementActivity(){const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,"central","READ");const rows=await providers!.db.auditEvent.findMany({where:{scope:"central"},orderBy:[{createdAt:"desc"},{id:"desc"}],take:100});const ids=[...new Set(rows.map(r=>r.actorId))];const actors=await providers!.db.adminAccount.findMany({where:{id:{in:ids}},select:{id:true,email:true}});return rows.map(r=>({at:r.createdAt.toISOString(),actor:actors.find(a=>a.id===r.actorId)?.email??r.actorId,action:r.action,source:r.sourceAddressEncrypted&&process.env.CEM_AUDIT_ENCRYPTION_KEY?decryptAuditAddress(r.sourceAddressEncrypted,process.env.CEM_AUDIT_ENCRYPTION_KEY,r.actorId):r.sourceHash?.slice(0,16)??''}));}
export const workspacePdfUpload=createDocumentUploadHandler({adminOrigin:process.env.CEM_ADMIN_ORIGIN??"https://unconfigured.invalid",ready:()=>setupConfigured()&&!!process.env.CEM_DOCUMENT_ROOT,async authorize(request){const rate=await authenticationContext(request);if(!await rate.limiter.consume(`workspace-pdf:${rate.sourceKey}`,60,3600))throw new RequestRejected(429);const context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:(await cookies()).get("__Host-cem-admin")?.value??"",origin:request.headers.get("origin"),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get("x-cem-csrf")};await providers!.db.$transaction(async tx=>{const {settingsEditorMode}=await import("@cem/auth");const actor=await authorize(tx,context,"central","WRITE",new Date(),true);await authorize(tx,context,"central","PUBLISH",new Date(),true);if(!settingsEditorMode(actor))throw new AccessDenied();},{isolationLevel:"Serializable"});return async(bytes,mime)=>{if(mime!=="application/pdf")throw new RequestRejected(400);const clean=await sanitizePdf(bytes),saved=await createDocumentFileRepository(providers!.db,process.env.CEM_DOCUMENT_ROOT!).upload(context,clean,"application/pdf");await providers!.db.$transaction(async tx=>{const actor=await authorize(tx,context,"central","PUBLISH",new Date(),true);await tx.auditEvent.create({data:{actorId:actor.id,scope:"central",action:"PDF_SANITIZED",recordId:saved.id}});},{isolationLevel:"Serializable"});return {...saved,url:`/workspace-files/${saved.id}.pdf`};};}});
export async function publicWorkspacePdf(file:string){const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};try{if(!/^[0-9a-f-]{36}\.pdf$/.test(file)||!setupConfigured()||!process.env.CEM_DOCUMENT_ROOT)throw Error();const settings=await publishedCentralSettings();if(!settings?.workspace||![...Object.values(settings.workspace.pdfs),...(settings.workspace.settings.documentsEnabled?settings.workspace.documents.map(d=>d.url):[])].includes("/workspace-files/"+file))return new Response(null,{status:404,headers});const meta=await providers!.db.documentFile.findUnique({where:{id:file.slice(0,-4)}});if(!meta||meta.scope!=="central"||meta.state!=="PENDING"||meta.bytes>16*1024*1024||!await providers!.db.auditEvent.findFirst({where:{recordId:meta.id,scope:"central",action:"PDF_SANITIZED"}}))throw Error();const path=await documentFilePath(process.env.CEM_DOCUMENT_ROOT,meta.id),st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.size!==meta.bytes)throw Error();const bytes=await readFile(path);if(createHash("sha256").update(bytes).digest("hex")!==meta.sha256)throw Error();return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"application/pdf"}});}catch{return new Response(null,{status:404,headers});}}

// Paged (5) and searchable application list. Decrypts at most 5000 latest records server-side, filters on
// non-identifying fields only (see @cem/core/participation-search) and returns masked rows. The query text
// is never written to logs or audit; only the fact that a search happened is audited.
export async function managementParticipations(params:URLSearchParams,request:Request){const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,"central","READ");if([...params.keys()].some(k=>params.getAll(k).length!==1))throw new RequestRejected(400);const {participationQuerySchema,participationMatches,PARTICIPATION_PAGE_SIZE}=await import('@cem/core/participation-search');const parsed=participationQuerySchema.safeParse(Object.fromEntries(params));if(!parsed.success)throw new RequestRejected(400);const query=parsed.data;const searching=!!(query.q||query.profession||query.area||query.birthPlace||query.province);if(searching){const rate=await authenticationContext(request);if(!await rate.limiter.consume('participations:'+rate.sourceKey,60,300))throw new RequestRejected(429);}const hash=tokenDigest((await cookies()).get("__Host-cem-admin")?.value??"");const limit=5000;return providers!.db.$transaction(async tx=>{await tx.$executeRaw`SELECT set_config('cem.session_hash',${hash},true)`;type Row={id:string;payloadEncrypted:string;createdAt:Date};const rows=await tx.$queryRaw<Row[]>`SELECT id,"payloadEncrypted","createdAt" FROM "ParticipationRecord" WHERE kind=${query.kind} ORDER BY "createdAt" DESC,id DESC LIMIT ${limit+1}`;const key=process.env.CEM_PARTICIPATION_ENCRYPTION_KEY??"";const matched=rows.slice(0,limit).map(r=>({row:r,value:decryptParticipation(r.payloadEncrypted,key,r.id)})).filter(x=>!searching||participationMatches(x.value,query));const pages=Math.max(1,Math.ceil(matched.length/PARTICIPATION_PAGE_SIZE)),page=Math.min(query.page,pages);await tx.auditEvent.create({data:{actorId:account.id,scope:"central",action:searching?"PARTICIPATION_SEARCHED":"PARTICIPATION_READ",recordId:"participations:"+query.kind}});return {records:matched.slice((page-1)*PARTICIPATION_PAGE_SIZE,page*PARTICIPATION_PAGE_SIZE).map(x=>{const masked=maskParticipation(x.value);/* Management admins see contact e-mail/phone; other personal fields stay masked until the audited 30 s reveal. */return {id:x.row.id,...masked,email:x.value.email,phone:x.value.phone,...(masked.details&&x.value.details?{details:{...masked.details,email:x.value.details.email,phone:x.value.details.phone}}:{}),createdAt:x.row.createdAt.toISOString()};}),total:matched.length,page,pages,truncated:rows.length>limit};},{isolationLevel:"RepeatableRead",timeout:15000});}

export async function privateWorkspacePdf(file:string){const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox; default-src 'none'"};try{const editor=await currentSettingsEditor();if(!editor)return new Response(null,{status:401,headers});requireScope(editor.account.grants,"central","READ");requireScope(editor.account.grants,"central","PUBLISH");if(!/^[0-9a-f-]{36}\.pdf$/.test(file)||!process.env.CEM_DOCUMENT_ROOT)throw Error();const meta=await providers!.db.documentFile.findUnique({where:{id:file.slice(0,-4)}});if(!meta||meta.scope!=="central"||meta.state!=="PENDING"||meta.bytes>16*1024*1024||!await providers!.db.auditEvent.findFirst({where:{recordId:meta.id,scope:"central",action:"PDF_SANITIZED"}}))throw Error();const path=await documentFilePath(process.env.CEM_DOCUMENT_ROOT,meta.id),st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.size!==meta.bytes)throw Error();const bytes=await readFile(path);if(createHash("sha256").update(bytes).digest("hex")!==meta.sha256)throw Error();return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${file}"`}});}catch{return new Response(null,{status:404,headers});}}

function managedOrganisation(w:Workspace,code:string){const parent=w.offices.find(o=>o.key===code);if(!parent)return null;const office=(o:Workspace["offices"][number])=>({president:o.name||null,bio:o.bio||null,email:o.email||null,address:o.address||null,location:o.latitude!==null&&o.longitude!==null?{latitude:o.latitude,longitude:o.longitude}:null,...(o.photo?.desktop.startsWith("/medya/")?{photoMediaId:o.photo.desktop.slice(7)}:{})});return organisationSchema.parse({provinceCode:code,active:true,office:office(parent),districts:w.offices.filter(o=>o.province===code&&o.district).map(o=>({slug:o.district,name:geographicDistrict(code,o.district)!.name,active:true,office:office(o)}))});}

/** SEC: Clipboard import requires a real session, write grant, CSRF, rate and byte limits. */
export async function editorHtmlImport(request:Request){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
 try{
  if(!setupConfigured())throw new RequestRejected(503);
  const input=z.object({html:z.string().max(262144)}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!,524288));
  const context=await authenticationContext(request);
  if(!await context.limiter.consume('editor:source:'+context.sourceKey,60,3600))throw new RequestRejected(429);
  const token=(await cookies()).get('__Host-cem-admin')?.value??'';
  await providers!.db.$transaction(async tx=>authorize(tx,{accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:token,origin:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get('x-cem-csrf')},'central','WRITE',new Date(),true));
  let html:string;try{html=sanitizeEditorHtml(input.html);}catch{throw new RequestRejected(400);}return Response.json({html},{headers});
 }catch(error){return Response.json(cmsFailureBody(error,'İçerik temizlenemedi. Yetkinizi, boyutu ve biçimi kontrol edin.'),{status:cmsFailureStatus(error),headers:{...headers,...(error instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}
}

/** SEC: Real social credential API: 2FA grants, CSRF, bounded input, Redis quota; never returns tokens. */
export async function socialConnectionHttp(request:Request){const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};try{if(!setupConfigured())throw new RequestRejected(503);proxySourceKey(request.headers,process.env.CEM_PROXY_KEY!);providers??=initialize();const key=process.env.CEM_SOCIAL_ENCRYPTION_KEY;if(!key)throw new RequestRejected(503);const store=await cookies(),read=request.method==='GET',context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get('__Host-cem-admin')?.value??'',origin:read?process.env.CEM_ADMIN_ORIGIN!:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:read?store.get('__Host-cem-csrf')?.value??'':request.headers.get('x-cem-csrf')};const {managedSocialList,managedSocialCommand}=await import('@cem/db/social-managed');if(read)return Response.json({connections:await managedSocialList(providers!.db,context)},{headers});const body=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!,16384),rate=await authenticationContext(request);if(!await rate.limiter.consume('social:source:'+rate.sourceKey,30,600))throw new RequestRejected(429);return Response.json(await managedSocialCommand(providers!.db,context,key,body),{headers});}catch(error){return Response.json(cmsFailureBody(error,'İşlem tamamlanamadı. Oturumunuzu, yetkinizi ve bağlantı alanlarını kontrol edin.'),{status:cmsFailureStatus(error),headers:{...headers,...(error instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}}

let socialWorker:ReturnType<typeof createDatabase>|undefined;
export async function publicSocialFeed(){try{if(!process.env.CEM_SOCIAL_DATABASE_URL||!process.env.CEM_SOCIAL_ENCRYPTION_KEY)return Response.json({posts:[]},{headers:{'Cache-Control':'no-store'}});socialWorker??=createDatabase(process.env.CEM_SOCIAL_DATABASE_URL);const {workerSocialPosts}=await import('@cem/db/social-managed');return Response.json({posts:await workerSocialPosts(socialWorker,process.env.CEM_SOCIAL_ENCRYPTION_KEY)},{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({posts:[]},{status:503,headers:{'Cache-Control':'no-store'}});}}

// Anasayfa/Parti/Deneme Kadro editors: ADMIN on management ("admin") or moderator portal ("moderator").
export async function currentSettingsEditor(){const a=await currentPanelAccount();if(!a)return null;const {settingsEditorMode}=await import('@cem/auth');const mode=settingsEditorMode(a);return mode?{account:a,mode}:null;}
// Current central settings for a moderator (public-readable row); admins keep using managementSettings.
export async function editorSettings(){providers??=initialize();const row=await providers.db.siteSettings.findUnique({where:{scope:'central'}});return {version:row?.version??0,settings:(row?.payload??{}) as Record<string,unknown>};}
export async function currentAdministrator(){const a=await currentPanelAccount();return a?.role==='ADMIN'&&(process.env.CEM_PANEL_PORTAL??'management')==='management'?a:null;}
export async function editorialHttp(request:Request){const headers={'Cache-Control':'private, no-store'};try{const rate=await authenticationContext(request);if(!await rate.limiter.consume('editorial:'+rate.sourceKey,60,300))throw new RequestRejected(429);if(!await currentPanelAccount())throw new AccessDenied();const token=(await cookies()).get('__Host-cem-admin')?.value??'';const {editorialList,editorialSave}=await import('@cem/db/editorial');if(request.method==='GET')return Response.json(await editorialList(providers!.db,token),{headers});const input=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!,2097152);return Response.json(await editorialSave(providers!.db,{accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:token,origin:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get('x-cem-csrf')},input),{headers});}catch(e){return Response.json(cmsFailureBody(e,'İçerik işlemi tamamlanamadı.'),{status:cmsFailureStatus(e),headers:{...headers,...(e instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}}
export async function panelSecurityHttp(request:Request){const headers={'Cache-Control':'private, no-store'};try{const rate=await authenticationContext(request);if(!await rate.limiter.consume('panel-security:'+rate.sourceKey,10,300))throw new RequestRejected(429);const store=await cookies(),read=request.method==='GET',context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get('__Host-cem-admin')?.value??'',origin:read?process.env.CEM_ADMIN_ORIGIN!:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:read?store.get('__Host-cem-csrf')?.value??'':request.headers.get('x-cem-csrf')};const {panelSecurityRead,panelSecuritySave}=await import('@cem/db/panel-security');if(read)return Response.json(await panelSecurityRead(providers!.db,context,new Date(),process.env.CEM_AUDIT_ENCRYPTION_KEY),{headers});const input=await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!,16384);const result=await panelSecuritySave(providers!.db,context,input,request.headers.get('x-cem-client-ip')??'',process.env.CEM_TOTP_ENCRYPTION_KEY!);if(input&&typeof input==='object'&&'action' in input&&input.action==='ip-policy'){const {notifyAdministrators}=await import('@cem/db/panel-notices');const {contentDigest}=await import('@cem/db/publication');await notifyAdministrators(providers!.db,'ip:'+contentDigest(input));}return Response.json(result,{headers});}catch(e){return Response.json(cmsFailureBody(e,'Güvenlik işlemi tamamlanamadı. Yeniden doğrulama, IP veya sürüm kontrolü gerekli.'),{status:cmsFailureStatus(e),headers:{...headers,...(e instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}}

export async function editorialMediaList(){const a=await currentPanelAccount();if(!a)throw new AccessDenied();requireScope(a.grants,'central','READ');return providers!.db.media.findMany({where:{scope:'central',...(panelPortal()==='author'?{uploadedBy:a.id}:{})},select:{id:true,kind:true,width:true,height:true,duration:true,bytes:true},orderBy:{createdAt:'desc'},take:100});}

export async function publicationHttp(request:Request){const headers={'Cache-Control':'private, no-store'};try{const rate=await authenticationContext(request);if(!await rate.limiter.consume('publication:'+rate.sourceKey,20,300))throw new RequestRejected(429);const store=await cookies(),read=request.method==='GET',context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:store.get('__Host-cem-admin')?.value??'',origin:read?process.env.CEM_ADMIN_ORIGIN!:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:read?store.get('__Host-cem-csrf')?.value??'':request.headers.get('x-cem-csrf')};const {publicationList,publicationApply}=await import('@cem/db/publication');if(read)return Response.json(await publicationList(providers!.db,context,new Date(),process.env.CEM_AUDIT_ENCRYPTION_KEY),{headers});const input=z.object({action:z.enum(['approve','restore']),id:z.string().uuid()}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!));const result=await publicationApply(providers!.db,context,input);const {notifyAdministrators}=await import('@cem/db/panel-notices');await notifyAdministrators(providers!.db,'publication:'+input.action+':'+input.id);return Response.json(result,{headers});}catch(e){return Response.json(cmsFailureBody(e,'Onay/geri alma tamamlanamadı. Başka bir yönetici, yeniden doğrulama veya güncel sürüm gerekli.'),{status:cmsFailureStatus(e),headers:{...headers,...(e instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}}

export async function participationReveal(request:Request){const headers={'Cache-Control':'private, no-store'};try{const rate=await authenticationContext(request);if(!await rate.limiter.consume('pii-reveal:'+rate.sourceKey,10,300))throw new RequestRejected(429);const {id}=z.object({id:z.string().uuid()}).strict().parse(await readSetupRequest(request,process.env.CEM_ADMIN_ORIGIN!));const {requireRecentFactor}=await import('@cem/auth');const token=(await cookies()).get('__Host-cem-admin')?.value??'',context={accessEmail:(await requestHeaders()).get('x-cem-access-email')??undefined,sessionToken:token,origin:request.headers.get('origin'),adminOrigin:process.env.CEM_ADMIN_ORIGIN!,csrf:request.headers.get('x-cem-csrf')},now=new Date();return await providers!.db.$transaction(async tx=>{const a=await authorize(tx,context,'central','PUBLISH',now);const session=await tx.adminSession.findUniqueOrThrow({where:{tokenHash:tokenDigest(token)}});requireRecentFactor(session,now);const rows=await tx.$queryRaw<{id:string;payloadEncrypted:string;createdAt:Date}[]>`SELECT id,"payloadEncrypted","createdAt" FROM "ParticipationRecord" WHERE id=${id}`;if(!rows[0])throw new AccessDenied();await tx.auditEvent.create({data:{actorId:a.id,scope:'central',action:'PARTICIPATION_REVEALED',recordId:id}});return Response.json({id,...decryptParticipation(rows[0].payloadEncrypted,process.env.CEM_PARTICIPATION_ENCRYPTION_KEY!,id),createdAt:rows[0].createdAt.toISOString()},{headers});});}catch(e){return Response.json(cmsFailureBody(e,'Bilgiyi görmek için yayın yetkisi ve son 40 dakika içinde yeniden doğrulama gerekir.'),{status:cmsFailureStatus(e),headers:{...headers,...(e instanceof ReauthenticationRequired?{"X-Cem-Reauthentication":"required"}:{})}});}}

export async function managementActivityPage(page:number){
 if(!Number.isSafeInteger(page)||page<1||page>100000)throw new AccessDenied();
 const account=await currentAdministrator();if(!account)throw new AccessDenied();requireScope(account.grants,'central','READ');
 const token=(await cookies()).get('__Host-cem-admin')?.value??'';
 const {requireRead}=await import('@cem/db/management');
 return providers!.db.$transaction(async tx=>{
  await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
  await requireRead(tx,token,'central',new Date());
  const total=await tx.auditEvent.count({where:{scope:'central'}}),pages=Math.max(1,Math.ceil(total/10)),current=Math.min(page,pages);
  const rows=await tx.auditEvent.findMany({where:{scope:'central'},orderBy:[{createdAt:'desc'},{id:'desc'}],take:10,skip:(current-1)*10});
  const actors=await tx.adminAccount.findMany({where:{id:{in:[...new Set(rows.map(r=>r.actorId))]}},select:{id:true,email:true}});
  return {page:current,pages,total,records:rows.map(r=>({id:r.id,at:r.createdAt.toISOString(),actor:actors.find(a=>a.id===r.actorId)?.email??r.actorId,action:r.action,source:r.sourceAddressEncrypted&&process.env.CEM_AUDIT_ENCRYPTION_KEY?decryptAuditAddress(r.sourceAddressEncrypted,process.env.CEM_AUDIT_ENCRYPTION_KEY,r.actorId):r.sourceHash?.slice(0,16)??''}))};
 },{isolationLevel:'RepeatableRead',timeout:10000});
}
