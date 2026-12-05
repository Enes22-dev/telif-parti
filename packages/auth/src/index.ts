import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {isIP} from "node:net";
import bcrypt from "bcryptjs";
import { generateSecret, verify, generateURI } from "otplib";
import { z } from "zod";

export class AccessDenied extends Error { constructor() { super("Access denied"); } }
export class ReauthenticationRequired extends AccessDenied {}
export const loginSchema = z.object({email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),password:z.string().min(1).max(72),otp:z.string().regex(/^\d{6}$/)}).strict();
export function validPassword(value:string):boolean { return [...value].length>=15 && Buffer.byteLength(value,"utf8")<=72 && !/[\u0000]/u.test(value); }
export async function hashPassword(value:string):Promise<string> { if(!validPassword(value))throw new Error("Password must be 15 characters or more and at most 72 UTF-8 bytes");return bcrypt.hash(value,12); }
export async function checkPassword(value:string,hash:string):Promise<boolean> { if(Buffer.byteLength(value,"utf8")>72 || !/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(hash))return false;return bcrypt.compare(value,hash); }
export function newToken():string { return randomBytes(32).toString("base64url"); }
export function tokenDigest(value:string):string { if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new AccessDenied();return createHash("sha256").update(value).digest("hex"); }
export function equalDigest(left:string,right:string):boolean { return /^[a-f0-9]{64}$/.test(left)&&/^[a-f0-9]{64}$/.test(right)&&timingSafeEqual(Buffer.from(left,"hex"),Buffer.from(right,"hex")); }
function encryptionKey(value:string):Buffer { if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new Error("A 32-byte base64url encryption key is required");const key=Buffer.from(value,"base64url");if(key.length!==32)throw new Error("Invalid encryption key");return key; }
export function encryptSecret(secret:string,key:string,accountId:string):string {
  if(!/^[A-Z2-7]{32,64}$/.test(secret)||!accountId)throw new AccessDenied();
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encryptionKey(key),iv,{authTagLength:16});cipher.setAAD(Buffer.from(`cem:totp:v1:${accountId}`));
  const data=Buffer.concat([cipher.update(secret,"utf8"),cipher.final()]);return ["v1",iv.toString("base64url"),cipher.getAuthTag().toString("base64url"),data.toString("base64url")].join(".");
}
export function decryptSecret(value:string,key:string,accountId:string):string {
  const parts=value.split(".");if(parts.length!==4||parts[0]!=="v1"||value.length>250)throw new AccessDenied();
  try { const iv=Buffer.from(parts[1],"base64url"),tag=Buffer.from(parts[2],"base64url");if(iv.length!==12||tag.length!==16)throw new AccessDenied();const decipher=createDecipheriv("aes-256-gcm",encryptionKey(key),iv,{authTagLength:16});decipher.setAAD(Buffer.from(`cem:totp:v1:${accountId}`));decipher.setAuthTag(tag);return Buffer.concat([decipher.update(Buffer.from(parts[3],"base64url")),decipher.final()]).toString("utf8"); }catch{throw new AccessDenied();}
}
export function enrollmentSecret(email:string) { const secret=generateSecret();return {secret,uri:generateURI({issuer:"(Telif)-Parti",label:z.string().email().parse(email),secret})}; }
export async function verifyTotp(secret:string,otp:string,lastStep:number|null,now=new Date()):Promise<number|null> {
  if(!/^\d{6}$/.test(otp))return null;
  const result=await verify({strategy:"totp",secret,token:otp,epoch:Math.floor(now.getTime()/1000),epochTolerance:[30,0],...(lastStep===null?{}:{afterTimeStep:lastStep})});return result.valid&&"epoch" in result?Math.floor(result.epoch/30):null;
}

export type Account = {role?:PanelRole;id:string;email:string;passwordHash:string;verifiedAt:Date|null;totpConfirmedAt:Date|null;disabledAt:Date|null;totpSecretEncrypted:string|null;lastTotpStep:number|null};
export type Session = {portal?:string;stepUpAt?:Date|null;sourceAddressEncrypted?:string|null;sourceHash?:string|null;deviceHash?:string|null;tokenHash:string;accountId:string;csrfHash:string;secondFactorAt:Date|null;expiresAt:Date;lastSeenAt:Date;revokedAt:Date|null};
export const SESSION_SECONDS=8*60*60;
export const IDLE_SECONDS=30*60;
export function accountEnabled(account:Account):boolean { return !!account.verifiedAt&&!!account.totpConfirmedAt&&!!account.totpSecretEncrypted&&!account.disabledAt; }
export function sessionEnabled(session:Session,account:Account,now:Date):boolean { return portalAllowed(account.role,panelPortal())&&(session.portal??'management')===panelPortal()&&accountEnabled(account)&&session.accountId===account.id&&!session.revokedAt&&!!session.secondFactorAt&&session.secondFactorAt<=now&&session.expiresAt>now&&session.lastSeenAt<=now&&now.getTime()-session.lastSeenAt.getTime()<IDLE_SECONDS*1000; }
export function sessionCookie(secure:boolean) { return {name:secure?"__Host-cem-admin":"cem-admin-local",httpOnly:true,secure,sameSite:"strict" as const,path:"/",maxAge:SESSION_SECONDS}; }
export function requireMutation(origin:string|null,expectedOrigin:string,csrf:string|null,storedHash:string):void {
  if(!origin||origin!==new URL(expectedOrigin).origin||!csrf)throw new AccessDenied();
  if(!equalDigest(tokenDigest(csrf),storedHash))throw new AccessDenied();
}
export function requireScope(grants:readonly {scope:string;permission:string}[],scope:string,permission:"READ"|"WRITE"|"PUBLISH"):void {
  if(!/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/.test(scope)||!grants.some(g=>g.scope===scope&&g.permission===permission))throw new AccessDenied();
}
export type AuthStore = {
  findAccount(email:string):Promise<Account|null>;
  // Must recheck account state/hash and atomically claim the OTP step + insert session.
  issueSession(account:Account,step:number,session:Session,now:Date):Promise<boolean>;
};
export type RateLimiter = {consume(key:string,limit:number,windowSeconds:number):Promise<boolean>};
export type PublicAuthContext={origin:string|null;adminOrigin:string;sourceKey:string;limiter:RateLimiter};
export type AuthRequestContext=Omit<PublicAuthContext,"limiter">&{deviceKey?:string;accessEmail?:string;sourceIp?:string;auditKey?:string};
function requireAuthOrigin(context:AuthRequestContext):void {
  const expected=new URL(context.adminOrigin);
  const local=["localhost","127.0.0.1","[::1]"].includes(expected.hostname);
  if(expected.username||expected.password||expected.pathname!=="/"||expected.search||expected.hash||(!local&&expected.protocol!=="https:")||context.origin!==expected.origin||!context.origin||!/^[a-f0-9]{64}$/.test(context.sourceKey))throw new AccessDenied();
}
export async function requirePublicAuth(context:PublicAuthContext,token:string):Promise<void> {
  requireAuthOrigin(context);
  const digest=tokenDigest(token);
  const limits=await Promise.all([context.limiter.consume(`setup:source:${context.sourceKey}`,20,300),context.limiter.consume(`setup:token:${digest}`,5,300)]);
  if(limits.some(v=>!v))throw new AccessDenied();
}
export async function signIn(input:unknown,context:AuthRequestContext,store:AuthStore,limiter:RateLimiter,key:string,dummyHash:string,now=new Date()) {
  requireAuthOrigin(context);
  const data=loginSchema.safeParse(input);if(!data.success)throw new AccessDenied();
  const emailKey=createHash("sha256").update(data.data.email).digest("hex");
  // Both limits apply. Provider failure propagates: access never becomes unlimited.
  const limits=await Promise.all([limiter.consume(`auth:source:${context.sourceKey}`,20,300),limiter.consume(`auth:account:${emailKey}`,5,300)]);
  if(limits.some(v=>!v))throw new AccessDenied();
  const account=await store.findAccount(data.data.email);
  const passwordValid=await checkPassword(data.data.password,account?.passwordHash??dummyHash);
  if(!account||!passwordValid||!accountEnabled(account)||!portalAllowed(account.role,panelPortal())||(process.env.CEM_ACCESS_REQUIRED==="true"&&context.accessEmail!==account.email))throw new AccessDenied();
  const step=await verifyTotp(decryptSecret(account.totpSecretEncrypted!,key,account.id),data.data.otp,account.lastTotpStep,now);
  if(step===null)throw new AccessDenied();
  const token=newToken(),csrf=newToken();
  const session:Session={...(context.auditKey&&context.sourceIp?{sourceAddressEncrypted:encryptAuditAddress(context.sourceIp,context.auditKey,account.id)}:{}),portal:panelPortal(),sourceHash:context.sourceKey,deviceHash:context.deviceKey??null,tokenHash:tokenDigest(token),accountId:account.id,csrfHash:tokenDigest(csrf),secondFactorAt:now,expiresAt:new Date(now.getTime()+SESSION_SECONDS*1000),lastSeenAt:now,revokedAt:null};
  if(!await store.issueSession(account,step,session,now))throw new AccessDenied();
  return {token,csrf,expiresAt:session.expiresAt};
}

export type PanelRole='ADMIN'|'MODERATOR'|'AUTHOR';
export type PanelPortal='management'|'moderator'|'author';
export function panelPortal():PanelPortal{const p=process.env.CEM_PANEL_PORTAL??'management';if(!['management','moderator','author'].includes(p))throw new AccessDenied();return p as PanelPortal;}
export function portalAllowed(role:string|undefined,portal:PanelPortal){return (role??'ADMIN')==='ADMIN'||(role==='AUTHOR'&&portal==='author')||(role==='MODERATOR'&&portal==='moderator');}
// Site-section editing/approval capability per portal: full on management (ADMIN); limited "moderator" on the
// moderator portal (Anasayfa/Parti/Deneme Kadro sections and approving author stories). Authors have none.
export function settingsEditorMode(account:{role?:string}):'admin'|'moderator'|null{const portal=(process.env.CEM_PANEL_PORTAL??'management'),role=account.role??'ADMIN';if(portal==='management'&&role==='ADMIN')return 'admin';if(portal==='moderator'&&(role==='MODERATOR'||role==='ADMIN'))return 'moderator';return null;}
// Admin-only operations require an ADMIN account on the management portal; author/moderator portals stay restricted for everyone.
export function requireAdministratorRole(account:{role?:string}){if((account.role??'ADMIN')!=='ADMIN'||(process.env.CEM_PANEL_PORTAL??'management')!=='management')throw new AccessDenied();}
// Re-authentication window: 40 minutes; environment may only shorten it (1s..40min).
export function stepUpWindowMs(){const v=Number(process.env.CEM_STEP_UP_WINDOW_MS);return Number.isInteger(v)&&v>=1000&&v<=2400000?v:2400000;}
export function requireRecentFactor(session:{secondFactorAt:Date|null;stepUpAt?:Date|null},now=new Date()){const at=session.stepUpAt??session.secondFactorAt;if(!at||+at>+now||+now-+at>=stepUpWindowMs())throw new ReauthenticationRequired();}

export function encryptAuditAddress(address:string,key:string,accountId:string){if(!isIP(address))throw new AccessDenied();const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(key),iv,{authTagLength:16});cipher.setAAD(Buffer.from('cem:audit-ip:'+accountId));const data=Buffer.concat([cipher.update(address,'utf8'),cipher.final()]);return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),data.toString('base64url')].join('.');}
export function decryptAuditAddress(value:string,key:string,accountId:string){try{const p=value.split('.');if(p.length!==4||p[0]!=='v1'||value.length>240)throw new AccessDenied();const iv=Buffer.from(p[1],'base64url'),tag=Buffer.from(p[2],'base64url');if(iv.length!==12||tag.length!==16)throw new AccessDenied();const cipher=createDecipheriv('aes-256-gcm',encryptionKey(key),iv,{authTagLength:16});cipher.setAAD(Buffer.from('cem:audit-ip:'+accountId));cipher.setAuthTag(tag);const address=Buffer.concat([cipher.update(Buffer.from(p[3],'base64url')),cipher.final()]).toString('utf8');if(!isIP(address))throw new AccessDenied();return address;}catch{throw new AccessDenied();}}

export function requireAccessIdentity(account:{email:string},email:string|null|undefined){if(process.env.CEM_ACCESS_REQUIRED==='true'&&email!==account.email)throw new AccessDenied();}
