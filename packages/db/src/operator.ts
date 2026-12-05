import { pathToFileURL } from "node:url";
import { z } from "zod";
import { accountEnabled, hashPassword, newToken, tokenDigest } from "@cem/auth";
import { provinces } from "@cem/core";
import type { PrismaClient } from "../generated/client";
import { createDatabase } from "./client";
import { createMailer } from "@cem/auth/mail";
import { createRedisRateService } from "@cem/auth/redis";
import { checkAdministratorInfrastructure } from "./infrastructure";
import { checkDatabaseSchema } from "./schema-check";

type InvitationDelivery={flowReady:boolean;adminOrigin:string;sendVerification:(email:string,token:string,origin:string)=>Promise<void>};
const grantInput=z.object({email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),scopes:z.array(z.string().regex(/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/)).min(1).max(82),permissions:z.array(z.enum(["READ","WRITE","PUBLISH"])).min(1).max(3),mode:z.enum(["grant","revoke"])}).strict();
const pendingAdministratorInput=grantInput.omit({mode:true}).extend({role:z.enum(["ADMIN","MODERATOR","AUTHOR"]).default("ADMIN")}).strict();
export async function createPendingAdministrator(db:PrismaClient,input:unknown) {
  const value=pendingAdministratorInput.parse(input);
  if(new Set(value.scopes).size!==value.scopes.length||new Set(value.permissions).size!==value.permissions.length)throw new Error("Duplicate grants");
  const passwordHash=await hashPassword(newToken());
  return db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    // bootstrap remains the only way to initialize the first account.
    const initialized=await tx.adminAccount.findFirst({where:{disabledAt:null,verifiedAt:{not:null},totpConfirmedAt:{not:null},totpSecretEncrypted:{not:null}},select:{id:true}});
    if(!initialized)throw new Error("Complete the initial administrator setup first");
    if(await tx.adminAccount.findUnique({where:{email:value.email},select:{id:true}}))throw new Error("Account already exists");
    const account=await tx.adminAccount.create({data:{email:value.email,role:value.role,passwordHash,grants:{create:value.scopes.flatMap(scope=>value.permissions.map(permission=>({scope,permission})))}},select:{id:true}});
    for(const scope of value.scopes)await tx.auditEvent.create({data:{actorId:"system:operator",scope,action:"PENDING_ADMIN_CREATED",recordId:account.id}});
    return {created:true};
  },{isolationLevel:"Serializable"});
}
export async function disableAdministrator(db:PrismaClient,input:unknown,now=new Date()) {
  const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase()).parse(input);
  return db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    const account=await tx.adminAccount.findUnique({where:{email},select:{id:true}});
    if(!account)throw new Error("Account does not exist");
    // Repeat calls remain idempotent and revoke any remaining access artifacts.
    await tx.adminAccount.updateMany({where:{id:account.id,disabledAt:null},data:{disabledAt:now}});
    await tx.adminSession.updateMany({where:{accountId:account.id,revokedAt:null},data:{revokedAt:now}});
    await tx.adminToken.updateMany({where:{accountId:account.id,consumedAt:null},data:{consumedAt:now,secretEncrypted:null}});
    await tx.adminGrant.deleteMany({where:{accountId:account.id}});
    await tx.auditEvent.create({data:{actorId:"system:operator",scope:"central",action:"ADMIN_DISABLED",recordId:account.id}});
    return {disabled:true};
  },{isolationLevel:"Serializable"});
}
export async function changeAdministratorGrants(db:PrismaClient,input:unknown,now=new Date()){
  const value=grantInput.parse(input);
  if(new Set(value.scopes).size!==value.scopes.length||new Set(value.permissions).size!==value.permissions.length)throw new Error("Duplicate grants");
  return db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    const account=await tx.adminAccount.findUnique({where:{email:value.email}});
    if(!account||!accountEnabled(account))throw new Error("Enabled verified administrator required");
    if(value.mode==="grant")await tx.adminGrant.createMany({data:value.scopes.flatMap(scope=>value.permissions.map(permission=>({accountId:account.id,scope,permission}))),skipDuplicates:true});
    else await tx.adminGrant.deleteMany({where:{accountId:account.id,scope:{in:value.scopes},permission:{in:value.permissions}}});
    // Permission changes invalidate every active session; next login obtains fresh grants.
    await tx.adminSession.updateMany({where:{accountId:account.id,revokedAt:null},data:{revokedAt:now}});
    for(const scope of value.scopes)await tx.auditEvent.create({data:{actorId:"system:operator",scope,action:value.mode==="grant"?"OPERATOR_GRANTS_ADDED":"OPERATOR_GRANTS_REMOVED",recordId:account.id}});
    return {changed:true};
  },{isolationLevel:"Serializable"});
}
export async function invitePendingAdministrator(db:PrismaClient,input:unknown,delivery:InvitationDelivery,now=new Date()) {
  // The operator must verify deployed invitation/enrollment endpoints before delivery.
  if(delivery.flowReady!==true)throw new Error("Invitation flow is not ready");
  const origin=new URL(delivery.adminOrigin);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw new Error("HTTPS admin origin required");
  const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase()).parse(input);
  const token=newToken(),tokenHash=tokenDigest(token);
  const accountId=await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    const account=await tx.adminAccount.findUnique({where:{email}});
    if(!account||account.disabledAt||account.verifiedAt||account.totpConfirmedAt)throw new Error("Account is not pending");
    await tx.adminToken.updateMany({where:{accountId:account.id,purpose:"INVITE",consumedAt:null},data:{consumedAt:now}});
    // Keep the token expired until SMTP accepts it: a failed delivery never grants access.
    await tx.adminToken.create({data:{tokenHash,accountId:account.id,purpose:"INVITE",expiresAt:now}});
    await tx.auditEvent.create({data:{actorId:"system:operator",scope:"central",action:"INVITATION_CREATED",recordId:account.id}});
    return account.id;
  },{isolationLevel:"Serializable"});
  try{await delivery.sendVerification(email,token,origin.origin);}
  catch{
    // Even an ambiguous SMTP outcome cannot leave the new invitation usable.
    await db.adminToken.updateMany({where:{tokenHash,consumedAt:null},data:{consumedAt:new Date()}});
    throw new Error("Invitation delivery failed");
  }
  const activated=await db.adminToken.updateMany({where:{tokenHash,consumedAt:null,expiresAt:now},data:{expiresAt:new Date(now.getTime()+30*60*1000)}});
  if(activated.count!==1)throw new Error("Invitation activation failed");
  return {accountId,deliveryAccepted:true};
}

// Local operator access only; never expose these functions through an HTTP route.
export async function seedProvinces(db:PrismaClient) {
  await db.$transaction(async tx=>{
    for(const province of provinces)await tx.province.upsert({where:{code:province.code},create:{code:province.code,name:province.name,slug:province.slug},update:{name:province.name,slug:province.slug}});
  },{isolationLevel:"Serializable"});
}
export async function bootstrapAdministrator(db:PrismaClient,input:unknown) {
  const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase()).parse(input);
  // The random initial password is discarded; this pending account cannot sign in.
  const passwordHash=await hashPassword(newToken());
  return db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    if(await tx.adminAccount.count()!==0)throw new Error("Bootstrap already completed");
    const account=await tx.adminAccount.create({data:{email,passwordHash,grants:{create:[{scope:"central",permission:"READ"},{scope:"central",permission:"WRITE"},{scope:"central",permission:"PUBLISH"}]}},select:{id:true}});
    await tx.auditEvent.create({data:{actorId:"system:operator",scope:"central",action:"ADMIN_BOOTSTRAPPED",recordId:account.id}});
    return account;
  },{isolationLevel:"Serializable"});
}

// Recover only unfinished enrollment. Completed or disabled accounts cannot be reset here.
export async function restartPendingEnrollment(db:PrismaClient,input:unknown,now=new Date()) {
  const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase()).parse(input);
  const passwordHash=await hashPassword(newToken());
  return db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1128615217)`;
    const account=await tx.adminAccount.findUnique({where:{email}});
    if(!account||account.disabledAt||!account.verifiedAt||account.totpConfirmedAt||account.totpSecretEncrypted)throw new Error("Unfinished verified enrollment required");
    const changed=await tx.adminAccount.updateMany({where:{id:account.id,disabledAt:null,verifiedAt:{not:null},totpConfirmedAt:null,totpSecretEncrypted:null},data:{verifiedAt:null,passwordHash,lastTotpStep:null}});
    if(changed.count!==1)throw new Error("Enrollment state changed");
    await tx.adminToken.updateMany({where:{accountId:account.id,consumedAt:null},data:{consumedAt:now,secretEncrypted:null}});
    await tx.adminSession.updateMany({where:{accountId:account.id,revokedAt:null},data:{revokedAt:now}});
    await tx.auditEvent.create({data:{actorId:"system:operator",scope:"central",action:"UNFINISHED_ENROLLMENT_RESTARTED",recordId:account.id}});
    return {restarted:true};
  },{isolationLevel:"Serializable"});
}

const readinessSchema=z.object({provinceCode:z.string().refine(code=>provinces.some(province=>province.code===code)),siteReady:z.boolean(),expectedVersion:z.number().int().min(1).max(2147483646),externalChecksConfirmed:z.boolean()}).strict();
export async function setProvinceReadiness(db:PrismaClient,input:unknown){
  const value=readinessSchema.parse(input);
  if(value.siteReady&&!value.externalChecksConfirmed)throw new Error("External readiness checks required");
  return db.$transaction(async tx=>{
    const province=await tx.province.findUnique({where:{code:value.provinceCode}});
    if(!province||province.version!==value.expectedVersion)throw new Error("Province version conflict");
    if(value.siteReady&&province.active!==true)throw new Error("Active province required");
    const changed=await tx.province.updateMany({where:{code:value.provinceCode,version:value.expectedVersion,...(value.siteReady?{active:true}:{})},data:{siteReady:value.siteReady,version:{increment:1}}});
    if(changed.count!==1)throw new Error("Province version conflict");
    await tx.auditEvent.create({data:{actorId:"system:operator",scope:`il:${value.provinceCode}`,action:value.siteReady?"PROVINCE_SITE_ENABLED":"PROVINCE_SITE_DISABLED",recordId:value.provinceCode}});
    return {version:value.expectedVersion+1,siteReady:value.siteReady};
  },{isolationLevel:"Serializable"});
}
async function main() {
  const command=process.argv[2];
  if(process.argv.length!==3||!["check-schema","check-admin","seed-provinces","bootstrap-admin","create-admin","disable-admin","change-grants","province-readiness","invite-admin","restart-enrollment"].includes(command))throw new Error("Invalid operator command");
  let email="";
  if(command!=="seed-provinces"&&command!=="check-admin"&&command!=="check-schema"){
    for await(const chunk of process.stdin){email+=chunk.toString();if(Buffer.byteLength(email)>8192)throw new Error("Invalid input");}
  }
  const db=createDatabase();
  try {
    if(command==="check-schema"){console.log(JSON.stringify(await checkDatabaseSchema(db)));return;}
    if(command==="check-admin"){
      const rates=createRedisRateService(process.env.REDIS_URL??"",process.env.CEM_DB_TRANSPORT,process.env.NODE_ENV==="production");
      try{await rates.connect();const checks=await checkAdministratorInfrastructure(db,rates.limiter,process.env.CEM_TOTP_ENCRYPTION_KEY??"",process.env.CEM_PROXY_KEY??"");console.log(JSON.stringify(checks));}finally{rates.close();}
      return;
    }
    if(command==="seed-provinces")await seedProvinces(db);
    else if(command==="bootstrap-admin")await bootstrapAdministrator(db,email);
    else if(command==="create-admin")await createPendingAdministrator(db,JSON.parse(email));
    else if(command==="disable-admin")await disableAdministrator(db,email);
    else if(command==="restart-enrollment")await restartPendingEnrollment(db,email);
    else if(command==="change-grants")await changeAdministratorGrants(db,JSON.parse(email));
    else if(command==="invite-admin"){
      const flowReady=process.env.CEM_SETUP_FLOW_CONFIRMED==="true"&&process.env.CEM_ADMIN_AUTH_ENABLED==="true";
      if(!flowReady)throw new Error("Invitation flow is not ready");
      const mailer=createMailer({host:process.env.SMTP_HOST??"",port:Number(process.env.SMTP_PORT),user:process.env.SMTP_USER??"",password:process.env.SMTP_PASSWORD??"",from:process.env.SMTP_FROM??""});
      try{await invitePendingAdministrator(db,email,{flowReady,adminOrigin:process.env.CEM_ADMIN_ORIGIN??"",sendVerification:mailer.sendVerification});}finally{mailer.close();}
    }
    else await setProvinceReadiness(db,JSON.parse(email));
    console.log(command==="seed-provinces"?"Province catalogue initialized; existing statuses preserved.":command==="bootstrap-admin"||command==="create-admin"?"Pending administrator created. Email verification and 2FA remain mandatory; no login enabled.":command==="disable-admin"?"Administrator disabled; grants, active sessions and pending tokens revoked.":command==="restart-enrollment"?"Unfinished setup revoked. Send a new invitation; email verification and 2FA remain mandatory.":command==="invite-admin"?"Invitation accepted by SMTP. Inbox delivery and administrator enrollment still require verification.":command==="province-readiness"?"Province readiness updated; external checks are operator attestations, not automated verification.":"Explicit grants updated; prior sessions revoked.");
  }finally{await db.$disconnect();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(()=>{console.error("Operator command failed; no credentials or database details are printed. Check configuration and existing account state.");process.exitCode=1;});
}


