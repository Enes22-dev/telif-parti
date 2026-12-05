import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import http from "node:http";
import { probeLoopback } from "./health.mjs";
const root=process.cwd();
function status(port,host,requestPath){return new Promise((resolve,reject)=>{
  const request=http.get({hostname:"127.0.0.1",port,path:requestPath,headers:{Host:host},agent:false,maxHeaderSize:8192},response=>{response.destroy();resolve(response.statusCode);});
  request.setTimeout(1000,()=>request.destroy(new Error("Standalone request timeout")));request.on("error",reject);
});}
async function check(app,port){
  const directory=path.join(root,"apps",app,".next","standalone");
  const appDirectory=path.join(directory,"apps",app);
  if(!existsSync(path.join(appDirectory,"server.js")))throw new Error("Run npm run build first");
  mkdirSync(path.join(appDirectory,".next","static"),{recursive:true});
  cpSync(path.join(root,"apps",app,".next","static"),path.join(appDirectory,".next","static"),{recursive:true});
  if(existsSync(path.join(root,"apps",app,"public")))cpSync(path.join(root,"apps",app,"public"),path.join(appDirectory,"public"),{recursive:true});
  const host=app==="web"?"public.example.org":"admin.example.org";
  const child=spawn(process.execPath,[path.join(appDirectory,"server.js")],{cwd:directory,env:{...process.env,NODE_ENV:"production",HOSTNAME:"127.0.0.1",PORT:String(port),CEM_CONTENT_MODE:"preview",CEM_PUBLIC_ORIGIN:"https://public.example.org",CEM_ADMIN_ORIGIN:"https://admin.example.org",CEM_ADMIN_DESIGN_PREVIEW:"true",CEM_ADMIN_AUTH_ENABLED:"false",NEXT_TELEMETRY_DISABLED:"1"},stdio:"ignore"});
  try{
    let healthy=false;
    for(let attempt=0;attempt<100;attempt++){healthy=await probeLoopback({port,host},1000);if(healthy)break;if(child.exitCode!==null)throw new Error(`${app} standalone exited`);await new Promise(resolve=>setTimeout(resolve,100));}
    if(!healthy)throw new Error(`${app} standalone response failed`);
    if(await status(port,"unknown.example.org","/")!==421)throw new Error("Standalone Host guard missing");
    if(app==="web"&&await status(port,host,"/illustrations/square.svg")!==200)throw new Error("Standalone public asset missing");
    if(app==="admin")for(const requestPath of ["/tasarim","/tasarim/akislar","/tasarim/kimlik","/tasarim/kayitlar"])if(await status(port,host,requestPath)!==404)throw new Error("Remote-design guard missing");
    console.log(`${app}: canonical Host health probe, unknown Host refusal and standalone asset/preview guard checks passed`);
  }finally{child.kill();}
}
await Promise.all([check("web",3130),check("admin",3131)]);
