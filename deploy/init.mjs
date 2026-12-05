import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, writeFileSync, lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export function validateConfiguration(publicDomain,adminDomain,email){
  const domain=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if(!domain.test(publicDomain)||!domain.test(adminDomain)||publicDomain===adminDomain||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n"{}$]/.test(email))throw new Error("Separate valid domains and an ACME email are required");
}
export function initialize(directory,publicDomain,adminDomain,email,preview=false){
  validateConfiguration(publicDomain,adminDomain,email);
  if(existsSync(path.join(directory,".env"))||existsSync(path.join(directory,"secrets")))throw new Error("Existing configuration is preserved; initialization refused");
  mkdirSync(directory,{recursive:true});
  const resolved=path.resolve(directory),stat=lstatSync(resolved),canonical=realpathSync(resolved);
  if(!stat.isDirectory()||stat.isSymbolicLink()||(process.platform==="win32"?canonical.toLowerCase()!==resolved.toLowerCase():canonical!==resolved))throw new Error("Redirected deployment directory rejected");
  mkdirSync(path.join(directory,"secrets"),{mode:0o700});chmodSync(path.join(directory,"secrets"),0o700);
  for(const name of ["db_owner","db_app","totp_key","participation_key","redis_password","proxy_key","audit_key","social_key","social_db"])writeFileSync(path.join(directory,"secrets",name),randomBytes(32).toString("base64url")+"\n",{mode:0o444,flag:"wx"});
  // Read-only secret files are container-readable; their host directory is owner-only.
  writeFileSync(path.join(directory,".env"),`PUBLIC_DOMAIN=${publicDomain}\nADMIN_DOMAIN=${adminDomain}\nACME_EMAIL=${email}\nAUTHOR_DOMAIN=yazar.${publicDomain.replace(/^www\./,'')}\nMODERATOR_DOMAIN=mod.${publicDomain.replace(/^www\./,'')}\nPANEL_ALLOWED_IPS=\nACCESS_REQUIRED=false\nACCESS_ISSUER=\nADMIN_ACCESS_AUD=\nAUTHOR_ACCESS_AUD=\nMODERATOR_ACCESS_AUD=\nHSTS_SECONDS=300\nCONTENT_MODE=${preview?"preview":"live"}\nADMIN_AUTH_ENABLED=false\nRELEASE_TAG=local\nNODE_IMAGE=node:24.22.1-bookworm-slim\nPOSTGRES_IMAGE=postgres:18-bookworm\nREDIS_IMAGE=redis:8-alpine\nCADDY_IMAGE=caddy:2-alpine\n`,{mode:0o600,flag:"wx"});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [publicDomain,adminDomain,email,option]=process.argv.slice(2);
  if(option&&option!=="--preview")throw new Error("Only --preview is supported");
  initialize(path.dirname(fileURLToPath(import.meta.url)),publicDomain??"",adminDomain??"",email??"",option==="--preview");
  console.log("Deployment configuration generated. No secrets are printed.");
}
