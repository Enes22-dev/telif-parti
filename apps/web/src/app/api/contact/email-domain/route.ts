import {provinceForHost} from "@cem/core/organisation";
import {strictJsonParse} from "@cem/core/security";
import {validMailDomain,mailDomain,type DomainResult} from "../../../../lib/email-domain";
export const runtime="nodejs";
const cache=new Map<string,{result:DomainResult;until:number}>();let running=0,tokens=30,last=Date.now();
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function POST(request:Request){
 const reply=(result:DomainResult,status=200)=>Response.json({result},{status,headers});
 const origin=process.env.CEM_PUBLIC_ORIGIN??"http://127.0.0.1:3000";
 let allowedOrigin=false;try{const source=new URL(request.headers.get("origin")??"");allowedOrigin=source.origin===request.headers.get("origin")&&(source.origin===origin||(source.protocol===new URL(origin).protocol&&!!provinceForHost(source.host,process.env.CEM_PROVINCE_CODES)));}catch{}
 if(!allowedOrigin||(request.headers.get("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"))return reply("unavailable",403);
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type")??"")||request.headers.has("content-encoding"))return reply("unavailable",415);
 const length=request.headers.get("content-length");if(length&&(!/^\d+$/.test(length)||Number(length)>300))return reply("unavailable",413);
 if(running>=4)return reply("unavailable",503);
 running++;let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;let timer:ReturnType<typeof setTimeout>|undefined;
 try{
 if(!request.body)return reply("invalid",400);reader=request.body.getReader();let size=0,reads=0;const chunks:Uint8Array[]=[];timer=setTimeout(()=>{void reader?.cancel().catch(()=>{});},2000);
 while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>300||++reads>300){await reader.cancel();return reply("invalid",413);}chunks.push(r.value);}
 clearTimeout(timer);const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 const value=strictJsonParse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)) as {domain?:unknown}|null;if(!value||Array.isArray(value)||Object.keys(value).length!==1||!validMailDomain(value.domain))return reply("invalid",400);
 const now=Date.now(),saved=cache.get(value.domain);if(saved&&saved.until>now)return reply(saved.result);
 tokens=Math.min(30,tokens+(now-last)/2000);last=now;if(tokens<1)return reply("unavailable",429);tokens--;
 const result=await mailDomain(value.domain);if(cache.size>=256)cache.delete(cache.keys().next().value!);if(result!=="unavailable")cache.set(value.domain,{result,until:now+300000});return reply(result,result==="unavailable"?503:200);
 }catch{return reply("unavailable",400);}finally{clearTimeout(timer);reader?.releaseLock();running--;}
}
