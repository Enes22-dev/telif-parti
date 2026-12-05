import http from "node:http";
import { pathToFileURL } from "node:url";

export function healthTarget(app,environment=process.env){
  if(!["web","admin"].includes(app))throw new Error("Invalid health target");
  const origin=new URL(environment[app==="web"?"CEM_PUBLIC_ORIGIN":"CEM_ADMIN_ORIGIN"]??"");
  const local=["localhost","127.0.0.1","[::1]"].includes(origin.hostname);
  if(origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||(origin.protocol!=="https:"&&!(origin.protocol==="http:"&&local)))throw new Error("Invalid health origin");
  return {port:app==="web"?3000:3001,host:origin.host};
}
// Only loopback is contacted. The origin supplies Host, never a destination URL.
export function probeLoopback({port,host},timeoutMs=3000){
  if(!Number.isInteger(port)||port<1||port>65535||typeof host!=="string"||host.length>253||/[\x00-\x20\x7f\\]/.test(host)||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw new Error("Invalid health request");
  const parsed=new URL(`http://${host}`);
  if(parsed.username||parsed.password||parsed.pathname!=="/"||parsed.search||parsed.hash||parsed.host!==host.toLowerCase())throw new Error("Invalid health host");
  return new Promise(resolve=>{
    let settled=false;
    const request=http.get({hostname:"127.0.0.1",port,path:port===3001?"/healthz":"/",method:"GET",agent:false,maxHeaderSize:8192,headers:{Host:host}},response=>{
      const healthy=response.statusCode===200&&response.headers["x-content-type-options"]==="nosniff";
      response.destroy();finish(healthy);
    });
    const deadline=setTimeout(()=>finish(false),timeoutMs);
    function finish(value){if(settled)return;settled=true;clearTimeout(deadline);request.destroy();resolve(value);}
    request.on("error",()=>finish(false));
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==3)throw new Error("Invalid health operation");
    process.exitCode=await probeLoopback(healthTarget(process.argv[2]))?0:1;
  }catch{process.exitCode=1;}
}
