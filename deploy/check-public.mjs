import http from "node:http";
import https from "node:https";
import {pathToFileURL} from "node:url";
import provinceDomains from "./province-domains.json" with {type:"json"};

const publicPaths=["/","/parti-hakkinda","/deneme-kadro/myk","/teskilatlar","/haberler","/gundem","/iletisim","/katilin","/katilin/uyelik","/katilin/gonulluluk","/arama"];
const optionalPaths=["/belgeler","/deneme-kadro/kadin-kollari","/deneme-kadro/genclik-kollari"];
const previewPaths=["/tasarim","/tasarim/akislar","/tasarim/kayitlar","/tasarim/kimlik"];
const forbiddenPaths=["/.env","/.git/config","/politikalar"];
const paths=new Set([...publicPaths,...optionalPaths,...previewPaths,...forbiddenPaths,"/api/media/library?scope=central"]);
const fail=()=>new Error("Public deployment prerequisite failed; no response body or configuration values are printed.");
function origin(value){
  const url=new URL(value??"");
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.pathname!=="/"||url.search||url.hash||url.hostname.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname)||url.hostname.endsWith(".localhost"))throw fail();
  return url;
}
export function deploymentTargets(environment=process.env){
  const web=origin(environment.CEM_PUBLIC_ORIGIN),admin=origin(environment.CEM_ADMIN_ORIGIN);
  if(web.origin===admin.origin)throw fail();
  const codes=environment.CEM_PROVINCE_CODES??"";
  if(typeof codes!=="string"||codes.length>242)throw fail();
  const selected=codes?codes.split(","):[];
  if(new Set(selected).size!==selected.length||selected.some(code=>!Object.hasOwn(provinceDomains,code)))throw fail();
  return {web:web.origin,admin:admin.origin,provinces:selected.map(code=>`https://${provinceDomains[code]}`)};
}
// No bodies, redirects, cookies or credentials. TLS verification is always enabled.
export function deploymentHeaders(originValue,pathname,plain=false,dependencies={}){
  const target=origin(originValue),timeoutMs=dependencies.timeoutMs??8000;
  if(!paths.has(pathname)||typeof plain!=="boolean"||(plain&&pathname!=="/")||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>8000)throw fail();
  const transport=plain?(dependencies.http??http):(dependencies.https??https);
  return new Promise((resolve,reject)=>{
    let request,settled=false;
    const deadline=setTimeout(()=>finish(null),timeoutMs);
    function finish(result){if(settled)return;settled=true;clearTimeout(deadline);request?.destroy();result?resolve(result):reject(fail());}
    try{
      request=transport.request({hostname:target.hostname,port:plain?80:443,path:pathname,method:"GET",agent:false,maxHeaderSize:16384,rejectUnauthorized:true,headers:{Accept:"text/html, application/json", "Accept-Encoding":"identity"}},response=>{
        const result={status:response.statusCode,headers:{...response.headers}};
        response.destroy();finish(result);
      });
      request.on("error",()=>finish(null));
      request.on("upgrade",(_response,socket)=>{socket.destroy();finish(null);});
      request.end();
    }catch{finish(null);}
  });
}
function header(response,name){const value=response.headers[name];if(typeof value!=="string")throw fail();return value;}
function noCookie(response){if(response.headers["set-cookie"]!==undefined)throw fail();}
export function deploymentSecurity(response,admin=false){
  noCookie(response);
  if(header(response,"x-content-type-options")!=="nosniff"||header(response,"x-frame-options")!=="DENY"||header(response,"referrer-policy")!==(admin?"no-referrer":"strict-origin-when-cross-origin"))throw fail();
  for(const [name,value] of [["cross-origin-opener-policy","same-origin"],["cross-origin-resource-policy","same-origin"],["cross-origin-embedder-policy","require-corp"]])if(header(response,name)!==value)throw fail();
  const ages=header(response,"strict-transport-security").split(";").map(value=>value.trim()).filter(value=>/^max-age=/i.test(value));
  if(ages.length!==1||!/^max-age=\d+$/i.test(ages[0])||Number(ages[0].split("=")[1])<15552000)throw fail();
  const permissions=header(response,"permissions-policy").replaceAll(" ","");
  for(const value of ["camera=()","microphone=()","geolocation=()","payment=()"]){const matching=permissions.split(",").filter(item=>item.startsWith(value.split("=")[0]+"="));if(matching.length!==1||matching[0]!==value)throw fail();}
  const csp=header(response,"content-security-policy"),directives=csp.split(";").map(value=>value.trim()).filter(Boolean);
  if(new Set(directives.map(value=>value.split(/\s+/)[0])).size!==directives.length)throw fail();
  for(const value of ["default-src 'none'","object-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'self'"])if(!directives.includes(value))throw fail();
  const scripts=directives.filter(value=>value.startsWith("script-src "));
  const nonce=scripts[0]?.match(/'nonce-([a-f0-9]{32})'/)?.[1];
  if(scripts.length!==1||!nonce||!scripts[0].includes("'strict-dynamic'")||scripts[0].includes("'unsafe-inline'")||csp.includes("'unsafe-eval'"))throw fail();
  if(admin&&!header(response,"cache-control").split(",").map(value=>value.trim()).includes("no-store"))throw fail();
  return nonce;
}
export async function checkPublicDeployment(environment=process.env,dependencies={}){
  const targets=deploymentTargets(environment);
  for(const target of [targets.web,targets.admin,...targets.provinces]){
    const redirect=await deploymentHeaders(target,"/",true,dependencies);noCookie(redirect);
    if(![301,308].includes(redirect.status)||header(redirect,"location")!==target+"/")throw fail();
  }
  let firstNonce;
  for(const pathname of publicPaths){
    const response=await deploymentHeaders(targets.web,pathname,false,dependencies);
    if(response.status!==200||!header(response,"content-type").startsWith("text/html"))throw fail();
    const nonce=deploymentSecurity(response);
    if(pathname==="/")firstNonce=nonce;
  }
  const repeated=await deploymentHeaders(targets.web,"/",false,dependencies);
  if(repeated.status!==200||deploymentSecurity(repeated)===firstNonce)throw fail();
  // These sections may intentionally be disabled in the panel. A 404 is allowed;
  // service failures are not. Their actual status remains visible in the report.
  const optionalRouteStatuses={};
  for(const pathname of optionalPaths){const response=await deploymentHeaders(targets.web,pathname,false,dependencies);if(![200,404].includes(response.status))throw fail();deploymentSecurity(response);optionalRouteStatuses[pathname]=response.status;}
  const admin=await deploymentHeaders(targets.admin,"/",false,dependencies);
  if(admin.status!==200||!header(admin,"content-type").startsWith("text/html"))throw fail();deploymentSecurity(admin,true);
  for(const target of targets.provinces){const response=await deploymentHeaders(target,"/",false,dependencies);if(response.status!==200||!header(response,"content-type").startsWith("text/html"))throw fail();deploymentSecurity(response);}
  for(const target of [targets.web,targets.admin])for(const pathname of forbiddenPaths){const response=await deploymentHeaders(target,pathname,false,dependencies);noCookie(response);if(response.status!==404)throw fail();}
  for(const pathname of previewPaths){const response=await deploymentHeaders(targets.admin,pathname,false,dependencies);noCookie(response);if(response.status!==404)throw fail();}
  const library=await deploymentHeaders(targets.admin,"/api/media/library?scope=central",false,dependencies);noCookie(library);
  if(![401,403,503].includes(library.status)||!header(library,"cache-control").includes("no-store")||header(library,"x-content-type-options")!=="nosniff")throw fail();
  return {httpsHeaders:true,httpRedirection:true,publicRoutes:true,optionalRouteStatuses,anonymousAdminBlocked:true,remotePreviewClosed:true,provinceDomainsChecked:targets.provinces.length,anonymousAdminStatus:library.status};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{if(process.argv.length!==2)throw fail();console.log(JSON.stringify(await checkPublicDeployment()));}
  catch{console.error(fail().message);process.exitCode=1;}
}
