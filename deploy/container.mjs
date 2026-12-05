import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
const commands=["check-schema","check-admin","seed-provinces","bootstrap-admin","create-admin","disable-admin","change-grants","province-readiness","invite-admin","restart-enrollment"];
export function containerEnvironment(args,readSecret=name=>readFileSync(`/run/secrets/${name}`,"utf8")){
  const [mode,command]=args;
  if(!["admin","migrate","operator"].includes(mode)||(mode==="operator"?(args.length!==2||!commands.includes(command)):args.length!==1))throw new Error("Invalid container operation");
  function secret(name){const value=readSecret(name).trim();if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new Error("Invalid deployment secret");return value;}
  const runtimeRole=mode==="admin"||(mode==="operator"&&["invite-admin","check-admin"].includes(command)),user=runtimeRole?"cem_runtime":"cem_migrator";
  const environment={DATABASE_URL:`postgresql://${user}:${secret(runtimeRole?"db_app":"db_owner")}@postgres:5432/cem?sslmode=disable`};
  if(mode==="admin"||(mode==="operator"&&command==="check-admin")){
    environment.CEM_TOTP_ENCRYPTION_KEY=secret("totp_key");environment.CEM_PROXY_KEY=secret("proxy_key");environment.REDIS_URL=`redis://:${secret("redis_password")}@redis:6379/0`;
  }
  if(mode==="admin"){environment.CEM_AUDIT_ENCRYPTION_KEY=secret("audit_key");environment.CEM_PARTICIPATION_ENCRYPTION_KEY=secret("participation_key");environment.CEM_SOCIAL_ENCRYPTION_KEY=secret("social_key");environment.CEM_SOCIAL_DATABASE_URL=`postgresql://cem_social_worker:${secret("social_db")}@postgres:5432/cem?sslmode=disable`;}
  return {mode,command,environment};
}
async function main(){
  const {mode,command,environment}=containerEnvironment(process.argv.slice(2));Object.assign(process.env,environment);
  if(mode==="admin")await import("./apps/admin/server.js");
  else{
    const args=mode==="operator"?["exec","--","tsx","packages/db/src/operator.ts",command]:["exec","-w","@cem/db","--","prisma","migrate","deploy"];
    const child=spawn("npm",args,{stdio:"inherit",env:process.env});
    for(const signal of ["SIGTERM","SIGINT"])process.on(signal,()=>child.kill(signal));
    child.on("error",()=>{console.error("Container operation could not start; no secret values are printed.");process.exitCode=1;});
    child.on("exit",async code=>{if(code===0&&mode==="migrate"){try{await (await import("./provision-social.mjs")).configureSocialRole();}catch{console.error("Social role provisioning failed; no secrets printed.");process.exit(1);}}if(code===0&&mode==="migrate"&&process.env.CEM_FORMS_ENABLED==="true"){try{await (await import("./provision-forms.mjs")).configureFormRole();}catch{console.error("Form role provisioning failed; no secrets are printed.");process.exit(1);}}process.exit(code??1);});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error("Container configuration failed; no secret values are printed.");process.exitCode=1;});

