import {validatedEditorBlocks} from "./editor-sanitizer";
import {workspaceImages,workspaceVideos,workspaceSchema} from "@cem/core/workspace";
import seed from "@cem/core/data/workspace-defaults.json";
import { AccessDenied, accountEnabled, decryptSecret, encryptSecret, enrollmentSecret, newToken, requireMutation, requirePublicAuth, requireScope, sessionEnabled, tokenDigest, verifyTotp, type Account, type AuthStore, type PublicAuthContext, type Session,requireAccessIdentity,requireAdministratorRole,panelPortal,settingsEditorMode,requireRecentFactor } from "@cem/auth";
import { entrySchema } from "@cem/core";
import { entrySearchText } from "@cem/core/public-content";
import { siteSettingsSchema } from "@cem/core/cms";
import { organisationSchema, officeSchema,districtCreateSchema,emptyOffice } from "@cem/core/organisation";
import { z } from "zod";
import { RequestRejected } from "@cem/auth/http";
import type { PrismaClient, Prisma } from "../generated/client";

export function createAuthStore(db:PrismaClient):AuthStore {
  return {
    async findAccount(email){return db.adminAccount.findUnique({where:{email}});},
    async issueSession(account:Account,step:number,session:Session) {
      return db.$transaction(async tx=>{
        const changed=await tx.adminAccount.updateMany({where:{id:account.id,passwordHash:account.passwordHash,disabledAt:null,verifiedAt:{not:null},totpConfirmedAt:{not:null},totpSecretEncrypted:account.totpSecretEncrypted,OR:[{lastTotpStep:null},{lastTotpStep:{lt:step}}]},data:{lastTotpStep:step}});
        if(changed.count!==1)return false;
        await tx.adminSession.create({data:{...session,portal:session.portal??"management"}});
        await tx.auditEvent.create({data:{sourceHash:session.sourceHash??null,sourceAddressEncrypted:session.sourceAddressEncrypted??null,actorId:account.id,scope:"central",action:"SESSION_CREATED",recordId:session.tokenHash}});
        return true;
      },{isolationLevel:"Serializable"});
    }
  };
}
export type MutationContext={sessionToken:string;origin:string|null;adminOrigin:string;csrf:string|null;accessEmail?:string;approvalId?:string;restoreRevision?:string};
export async function authorize(tx:Prisma.TransactionClient,context:MutationContext,scope:string,permission:"READ"|"WRITE"|"PUBLISH",now:Date,editorial=false) {
  const session=await tx.adminSession.findUnique({where:{tokenHash:tokenDigest(context.sessionToken)},include:{account:{include:{grants:true}}}});
  if(!session||!sessionEnabled(session,session.account,now))throw new AccessDenied();
  requireAccessIdentity(session.account,context.accessEmail);if(!editorial)requireAdministratorRole(session.account);
  requireMutation(context.origin,context.adminOrigin,context.csrf,session.csrfHash);
  requireScope(session.account.grants,scope,permission);
  if(session.sourceHash)await tx.$executeRaw`SELECT set_config('cem.session_hash',${session.tokenHash},true),set_config('cem.portal',${panelPortal()},true)`;
  await tx.adminSession.update({where:{tokenHash:session.tokenHash},data:{lastSeenAt:now}});
  return session.account;
}
const scopeSchema=z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/);
const organisationWriteSchema=z.object({provinceCode:organisationSchema.shape.provinceCode,districtSlug:z.string().max(100).regex(/^[a-z0-9-]+$/).refine(v=>!v.startsWith("-")&&!v.endsWith("-")&&!v.includes("--")).optional(),active:z.boolean().nullable(),office:officeSchema,expectedVersion:z.number().int().min(1).max(2147483646)}).strict();
export function createOrganisationRepository(db:PrismaClient) {
  return {async save(context:MutationContext,input:unknown,now=new Date()) {
    const value=organisationWriteSchema.parse(input),scope=`il:${value.provinceCode}`;
    return db.$transaction(async tx=>{
      const actor=await authorize(tx,context,scope,"WRITE",now);
      requireScope(actor.grants,scope,"PUBLISH");
      for(const id of [value.office.photoMediaId,value.office.bannerMediaId])if(id&&!await tx.media.findFirst({where:{id,scope}}))throw new AccessDenied();
      const parent=await tx.province.findUnique({where:{code:value.provinceCode}});
      if(!parent)throw new Error("Unknown province");
      const data={active:value.active,president:value.office as Prisma.InputJsonValue,version:{increment:1}};
      let recordId=value.provinceCode;
      if(value.districtSlug){
        if(value.office.bannerMediaId||value.office.xHandle)throw new Error("District scope excludes banner and social profile");
        if(parent.active===false&&value.active===true)throw new Error("Inactive province blocks district activation");
        const district=await tx.district.findUnique({where:{provinceCode_slug:{provinceCode:value.provinceCode,slug:value.districtSlug}}});
        if(!district||district.version!==value.expectedVersion)throw new Error("Organisation version conflict");
        const changed=await tx.district.updateMany({where:{id:district.id,provinceCode:value.provinceCode,version:value.expectedVersion},data});
        if(changed.count!==1)throw new Error("Organisation version conflict");
        recordId=district.id;
      }else{
        if(parent.version!==value.expectedVersion)throw new Error("Organisation version conflict");
        const changed=await tx.province.updateMany({where:{code:value.provinceCode,version:value.expectedVersion},data:{...data,...(value.active!==true?{siteReady:false}:{})}});
        if(changed.count!==1)throw new Error("Organisation version conflict");
        // All stored children are included, even when absent from the editor snapshot.
        if(value.active===false)await tx.district.updateMany({where:{provinceCode:value.provinceCode},data:{active:false,version:{increment:1}}});
      }
      await tx.auditEvent.create({data:{actorId:actor.id,scope,action:value.districtSlug?"DISTRICT_UPDATED":"PROVINCE_UPDATED",recordId}});
      return {recordId,version:value.expectedVersion+1};
    },{isolationLevel:"Serializable"});
  }};
}
export function createDistrictRepository(db:PrismaClient){
  return {async save(context:MutationContext,input:unknown,now=new Date()){
    const value=districtCreateSchema.parse(input),scope=`il:${value.provinceCode}`;
    return db.$transaction(async tx=>{
      const actor=await authorize(tx,context,scope,"WRITE",now);requireScope(actor.grants,scope,"PUBLISH");
      const parent=await tx.province.findUnique({where:{code:value.provinceCode}});
      if(!parent||parent.version!==value.expectedProvinceVersion)throw new Error("Organisation version conflict");
      if(await tx.district.count({where:{provinceCode:value.provinceCode}})>=100)throw new RequestRejected(409);
      const updated=await tx.province.updateMany({where:{code:value.provinceCode,version:value.expectedProvinceVersion},data:{version:{increment:1}}});
      if(updated.count!==1)throw new Error("Organisation version conflict");
      const row=await tx.district.create({data:{provinceCode:value.provinceCode,slug:value.slug,name:value.name,active:false,president:emptyOffice}});
      await tx.auditEvent.create({data:{actorId:actor.id,scope,action:"DISTRICT_CREATED_INACTIVE",recordId:row.id}});
      return {id:row.id,provinceVersion:value.expectedProvinceVersion+1};
    },{isolationLevel:"Serializable"}).catch((error:unknown)=>{if(error instanceof Error&&"code" in error&&error.code==="P2002")throw new Error("Organisation version conflict");throw error;});
  }};
}
const writeSchema=z.object({scope:scopeSchema,entry:entrySchema,expectedVersion:z.number().int().min(0).max(2147483646)}).strict().refine(value=>Buffer.byteLength(JSON.stringify(value),"utf8")<=65536,"Content exceeds 64 KiB");
const kinds={haber:"NEWS",gundem:"AGENDA",politika:"POLICY",kisi:"PERSON"} as const;
export function createContentRepository(db:PrismaClient) {
  return {
    async save(context:MutationContext,input:unknown,now=new Date()) {
      const {scope,entry,expectedVersion}=writeSchema.parse(input);
      return db.$transaction(async tx=>{
        const actor=await authorize(tx,context,scope,"WRITE",now);
        if(entry.mediaId&&!await tx.media.findFirst({where:{id:entry.mediaId,scope}}))throw new AccessDenied();
        if(entry.published)requireScope(actor.grants,scope,"PUBLISH");
        const data={title:entry.title,searchText:entrySearchText(entry),payload:entry as Prisma.InputJsonValue,status:entry.published?"PUBLISHED" as const:"DRAFT" as const,publishedAt:entry.published?new Date(entry.publishedAt):null};
        let id:string;
        if(expectedVersion===0){const record=await tx.content.create({data:{...data,scope,slug:entry.slug,kind:kinds[entry.kind]}});id=record.id;}
        else {const existing=await tx.content.findUnique({where:{scope_kind_slug:{scope,kind:kinds[entry.kind],slug:entry.slug}}});if(!existing||existing.version!==expectedVersion)throw new Error("Content version conflict");
          // Unpublishing also needs publishing authority; editors cannot silently withdraw public records.
          if(existing.status==="PUBLISHED")requireScope(actor.grants,scope,"PUBLISH");
          const result=await tx.content.updateMany({where:{id:existing.id,scope,version:expectedVersion},data:{...data,version:{increment:1}}});if(result.count!==1)throw new Error("Content version conflict");id=existing.id;
        }
        await tx.auditEvent.create({data:{actorId:actor.id,scope,action:entry.published?"CONTENT_PUBLISHED":"CONTENT_SAVED",recordId:id}});
        return {id,version:expectedVersion+1};
      },{isolationLevel:"Serializable"});
    },
    async published(scope:string,now=new Date()) {
      scopeSchema.parse(scope);
      if(scope!=="central"){const province=await db.province.findUnique({where:{code:scope.slice(3)},select:{active:true,siteReady:true}});if(!province?.active||!province.siteReady)return [];}
      const rows=await db.content.findMany({where:{scope,status:"PUBLISHED",publishedAt:{lte:now},kind:{in:["NEWS","AGENDA","POLICY","PERSON"]}},orderBy:{publishedAt:"desc"},take:100});
      return rows.flatMap(row=>{const result=entrySchema.safeParse(row.payload);return result.success&&result.data.published&&result.data.kind in kinds&&kinds[result.data.kind]===row.kind&&new Date(result.data.publishedAt)<=now?[result.data]:[];});
    }
  };
}
const settingsWriteSchema=z.object({scope:scopeSchema,settings:siteSettingsSchema,expectedVersion:z.number().int().min(0).max(2147483646)}).strict();
export function createSettingsRepository(db:PrismaClient) {
  return {async save(context:MutationContext,input:unknown,now=new Date()) {
    const parsedInput=settingsWriteSchema.parse(input),{scope,expectedVersion}=parsedInput;let settings=parsedInput.settings;
    // SEC: All four publication editors use the same server-validated JSON boundary.
    if(settings.workspace){for(const page of Object.values(settings.workspace.pages))page.blocks=validatedEditorBlocks(page.blocks);for(const story of settings.workspace.stories)story.blocks=validatedEditorBlocks(story.blocks);}
    return db.$transaction(async tx=>{
      const actor=await authorize(tx,context,scope,"WRITE",now,true);
      // Settings have no draft state: changing a live label/filter requires publication permission.
      requireScope(actor.grants,scope,"PUBLISH");
      // Full editing only for ADMIN on the management portal; on the moderator portal only Anasayfa/Parti/Deneme Kadro
      // parts are taken from the request and everything else is rebuilt from the current settings.
      const mode=settingsEditorMode(actor);if(!mode)throw new AccessDenied();requireRecentFactor(await tx.adminSession.findUniqueOrThrow({where:{tokenHash:tokenDigest(context.sessionToken)}}),now);
      if(mode==='moderator'){if(scope!=="central")throw new AccessDenied();const {applyModeratorScope}=await import("@cem/core/moderator-scope");const current=await tx.siteSettings.findUnique({where:{scope}});settings=siteSettingsSchema.parse(applyModeratorScope(current?.payload??{},settings));}
      if(settings.heroMediaId&&!await tx.media.findFirst({where:{id:settings.heroMediaId,scope}}))throw new AccessDenied();
      if(settings.banners){if(scope!=="central")throw new AccessDenied();for(const banner of settings.banners){for(const [role,width,height] of [["desktop",1920,900],["mobile",780,1040]] as const){const match=/^\/medya\/([0-9a-f-]{36})$/.exec(banner[role]);if(!match)throw new AccessDenied();const media=await tx.media.findFirst({where:{id:match[1],scope}});if(!media||media.width!==width||media.height!==height||media.bytes>2*1024*1024)throw new AccessDenied();}}}
      if(settings.workspace){if(scope!=="central")throw new AccessDenied();const defaults=new Set(workspaceImages(workspaceSchema.parse(seed)).flatMap(p=>[p.desktop,p.mobile]));const checked=new Set<string>();
        // The pre-188 workspace.stories copy is an archive (stories live in EditorialStory and are validated there);
        // it is neither public nor validated here, matching media deletion rules.
        const live={...settings.workspace,stories:[]};for(const photo of workspaceImages(live))for(const role of ["desktop","mobile"] as const){const url=photo[role];if(defaults.has(url)||checked.has(role+url))continue;checked.add(role+url);const match=/^\/medya\/([0-9a-f-]{36})$/.exec(url);if(!match)throw new AccessDenied();const m=await tx.media.findFirst({where:{id:match[1],scope}}),sizes=role==="desktop"?[[1920,900],[1920,738],[800,1000]]:[[780,1040],[800,1000]];if(!m||m.bytes>2097152||!sizes.some(([w,h])=>m.width===w&&m.height===h))throw new AccessDenied();}for(const url of workspaceVideos(live)){const match=/^\/medya\/([0-9a-f-]{36})$/.exec(url);if(!match)throw new AccessDenied();const video=await tx.media.findFirst({where:{id:match[1],scope,kind:'video'}});if(!video||video.bytes>50*1024*1024)throw new AccessDenied();}for(const url of [...Object.values(settings.workspace.pdfs),...settings.workspace.documents.map(d=>d.url)])if(url){const match=/^\/workspace-files\/([0-9a-f-]{36})\.pdf$/.exec(url);if(!match||!await tx.documentFile.findFirst({where:{id:match[1],scope,state:"PENDING"}})||!await tx.auditEvent.findFirst({where:{recordId:match[1],scope,action:"PDF_SANITIZED"}}))throw new AccessDenied();}}
      await tx.$executeRaw`SELECT set_config('cem.session_hash',${tokenDigest(context.sessionToken)},true)`;
      // Renaming a label is safe; removing an in-use ID would orphan a draft,
      // published or archived document. The same Serializable snapshot protects
      // this check against a concurrent document save.
      if(await tx.content.findFirst({where:{scope,kind:"DOCUMENT",NOT:{OR:settings.documentCategories.map(category=>({payload:{path:["categoryId"],equals:category.id}}))}},select:{id:true}}))throw new RequestRejected(409);
      if(process.env.CEM_PUBLICATION_GUARD==='true'){const {publicationGuard}=await import('./publication');const pending=await publicationGuard(tx,context,scope,settings as Prisma.InputJsonValue,expectedVersion,actor.id,now);if(pending)return {scope,version:expectedVersion,pending:true,requestId:pending};}
      if(expectedVersion===0)await tx.siteSettings.create({data:{scope,payload:settings as Prisma.InputJsonValue}});
      else {const changed=await tx.siteSettings.updateMany({where:{scope,version:expectedVersion},data:{payload:settings as Prisma.InputJsonValue,version:{increment:1}}});if(changed.count!==1)throw new Error("Settings version conflict");}
      await tx.auditEvent.create({data:{actorId:actor.id,scope,action:"SETTINGS_UPDATED",recordId:scope}});
      return {scope,version:expectedVersion+1};
    },{isolationLevel:"Serializable"});
  }};
}
// Single-use invitation consumption is atomic with password change and session revocation.
export async function acceptInvitation(db:PrismaClient,context:PublicAuthContext,token:string,passwordHash:string,now=new Date()) {
  await requirePublicAuth(context,token);
  if(!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(passwordHash))throw new AccessDenied();
  return db.$transaction(async tx=>{
    const stored=await tx.adminToken.findUnique({where:{tokenHash:tokenDigest(token)},include:{account:true}});
    if(!stored||stored.purpose!=="INVITE"||stored.consumedAt||stored.expiresAt<=now||stored.account.disabledAt||stored.account.verifiedAt||accountEnabled(stored.account))throw new AccessDenied();
    const consumed=await tx.adminToken.updateMany({where:{tokenHash:stored.tokenHash,consumedAt:null,expiresAt:{gt:now}},data:{consumedAt:now}});if(consumed.count!==1)throw new AccessDenied();
    await tx.adminAccount.update({where:{id:stored.accountId},data:{passwordHash,verifiedAt:now}});
    await tx.adminSession.updateMany({where:{accountId:stored.accountId,revokedAt:null},data:{revokedAt:now}});
    await tx.adminToken.updateMany({where:{accountId:stored.accountId,purpose:"INVITE",consumedAt:null},data:{consumedAt:now}});
    await tx.auditEvent.create({data:{actorId:stored.accountId,scope:"central",action:"EMAIL_VERIFIED",recordId:stored.accountId}});
    const enrollmentToken=newToken();
    await tx.adminToken.create({data:{tokenHash:tokenDigest(enrollmentToken),accountId:stored.accountId,purpose:"ENROLLMENT",expiresAt:new Date(now.getTime()+10*60*1000)}});
    return {enrollmentToken,requiresTotp:true};
  },{isolationLevel:"Serializable"});
}
export async function beginEnrollment(db:PrismaClient,context:PublicAuthContext,token:string,key:string,now=new Date()) {
  await requirePublicAuth(context,token);
  return db.$transaction(async tx=>{
    const stored=await tx.adminToken.findUnique({where:{tokenHash:tokenDigest(token)},include:{account:true}});
    if(!stored||stored.purpose!=="ENROLLMENT"||stored.consumedAt||stored.expiresAt<=now||stored.secretEncrypted||!stored.account.verifiedAt||stored.account.disabledAt||stored.account.totpConfirmedAt)throw new AccessDenied();
    const generated=enrollmentSecret(stored.account.email);
    const changed=await tx.adminToken.updateMany({where:{tokenHash:stored.tokenHash,consumedAt:null,secretEncrypted:null,expiresAt:{gt:now}},data:{secretEncrypted:encryptSecret(generated.secret,key,stored.accountId)}});
    if(changed.count!==1)throw new AccessDenied();
    return {secret:generated.secret,uri:generated.uri};
  },{isolationLevel:"Serializable"});
}
export async function finishEnrollment(db:PrismaClient,context:PublicAuthContext,token:string,otp:string,key:string,now=new Date()) {
  await requirePublicAuth(context,token);
  return db.$transaction(async tx=>{
    const stored=await tx.adminToken.findUnique({where:{tokenHash:tokenDigest(token)},include:{account:true}});
    if(!stored||stored.purpose!=="ENROLLMENT"||stored.consumedAt||stored.expiresAt<=now||!stored.secretEncrypted||!stored.account.verifiedAt||stored.account.disabledAt||stored.account.totpConfirmedAt)throw new AccessDenied();
    const step=await verifyTotp(decryptSecret(stored.secretEncrypted,key,stored.accountId),otp,null,now);if(step===null)throw new AccessDenied();
    const changed=await tx.adminAccount.updateMany({where:{id:stored.accountId,disabledAt:null,verifiedAt:{not:null},totpConfirmedAt:null},data:{totpSecretEncrypted:stored.secretEncrypted,totpConfirmedAt:now,lastTotpStep:step}});
    if(changed.count!==1)throw new AccessDenied();
    const consumed=await tx.adminToken.updateMany({where:{tokenHash:stored.tokenHash,consumedAt:null,expiresAt:{gt:now}},data:{consumedAt:now,secretEncrypted:null}});if(consumed.count!==1)throw new AccessDenied();
    await tx.adminToken.updateMany({where:{accountId:stored.accountId,purpose:"ENROLLMENT",consumedAt:null},data:{consumedAt:now,secretEncrypted:null}});
    await tx.auditEvent.create({data:{actorId:stored.accountId,scope:"central",action:"TOTP_ENABLED",recordId:stored.accountId}});
    return {requiresLogin:true};
  },{isolationLevel:"Serializable"});
}
export async function revokeSession(db:PrismaClient,context:MutationContext,now=new Date()) {
  return db.$transaction(async tx=>{
    const session=await tx.adminSession.findUnique({where:{tokenHash:tokenDigest(context.sessionToken)}});
    if(!session)throw new AccessDenied();requireMutation(context.origin,context.adminOrigin,context.csrf,session.csrfHash);
    await tx.adminSession.update({where:{tokenHash:session.tokenHash},data:{revokedAt:now}});
    await tx.auditEvent.create({data:{actorId:session.accountId,scope:"central",action:"SESSION_REVOKED",recordId:session.tokenHash}});
  },{isolationLevel:"Serializable"});
}

// Ends every session of the signed-in account, including stolen copies on other devices.
export async function revokeAllSessions(db:PrismaClient,context:MutationContext,now=new Date()) {
  return db.$transaction(async tx=>{
    const session=await tx.adminSession.findUnique({where:{tokenHash:tokenDigest(context.sessionToken)},include:{account:true}});
    if(!session||!sessionEnabled(session,session.account,now))throw new AccessDenied();
    requireMutation(context.origin,context.adminOrigin,context.csrf,session.csrfHash);
    // From author/moderator portals only that portal's sessions are closed; management may close all.
    const revoked=await tx.adminSession.updateMany({where:{accountId:session.accountId,revokedAt:null,...(panelPortal()==='management'?{}:{portal:panelPortal()})},data:{revokedAt:now}});
    await tx.auditEvent.create({data:{actorId:session.accountId,scope:"central",action:"SESSIONS_REVOKED_ALL",recordId:session.accountId}});
    return revoked.count;
  },{isolationLevel:"Serializable"});
}
