import http from 'node:http';
import https from 'node:https';
import { createWorkloadGate,createQueuedWorkloadGate } from '@cem/auth/workload';
import {publicQueryParams} from '@cem/core/public-content';
const incomingGate=createWorkloadGate(4);
const imageGate=createQueuedWorkloadGate(4,32,3000);
const bodyLimit=8*1024*1024;
export class InternalAdminError extends Error {constructor(public readonly status:number){super('Internal response unavailable');}}
type Dependencies={request:(options:http.RequestOptions,callback:(response:http.IncomingMessage)=>void)=>http.ClientRequest;timeoutMs:number};
export function internalPublicPath(path:string){
 const url=new URL(path,'http://admin:3001');
 if(url.origin!=='http://admin:3001'||url.hash||url.pathname!==path.split('?')[0])throw new Error('Internal path rejected');
 const code='(?:0[1-9]|[1-7][0-9]|8[01])';
 const simple=/^\/api\/public\/workspace-pdf\/[0-9a-f-]{36}\.pdf$/.test(url.pathname)||['/api/public/content','/api/public/provinces','/api/public/social','/api/public/gallery'].includes(url.pathname)||new RegExp(`^/api/public/(?:organisation|province-news)/${code}$`).test(url.pathname)||/^\/api\/public\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(url.pathname);
 if(simple){if(url.search)throw new Error('Internal query rejected');}
 else if(['/api/public/entries','/api/public/entry'].includes(url.pathname))publicQueryParams(url.searchParams,url.pathname==='/api/public/entry');
 else if(url.pathname==='/api/public/organisation-search'){
  if([...url.searchParams.keys()].some(key=>key!=='q')||url.searchParams.getAll('q').length!==1||(url.searchParams.get('q')??'').length>120||/[\x00-\x1f\x7f]/.test(url.searchParams.get('q')??''))throw new Error('Internal query rejected');
 }else throw new Error('Internal path rejected');
 return url.pathname+url.search;
}
// Node-only module. Only fixed Compose admin:3001 is contacted; origin supplies Host.
export async function getInternalAdmin(path:string,adminOrigin=process.env.CEM_ADMIN_ORIGIN??'',dependencies:Partial<Dependencies>={}):Promise<Response>{
 const requestPath=internalPublicPath(path),origin=new URL(adminOrigin);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||origin.host.length>253)throw new Error('Internal origin rejected');
 const local=process.env.CEM_LOCAL_PUBLIC_BRIDGE==='true';if(local&&origin.origin!=='https://localhost:3443')throw new Error('Local origin rejected');
 const timeoutMs=dependencies.timeoutMs??5000;if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw new Error('Internal timeout rejected');
 const pdf=requestPath.startsWith('/api/public/workspace-pdf/');const image=requestPath.startsWith('/api/public/media/');const maxBytes=pdf?16*1024*1024:image?50*1024*1024:bodyLimit;
 return (image?imageGate:incomingGate)(()=>new Promise<Response>((resolve,reject)=>{
  let settled=false,response:http.IncomingMessage|undefined,request:http.ClientRequest|undefined,bytes=0,parts=0;const chunks:Buffer[]=[];
  const deadline=setTimeout(()=>finish(new Error('Internal request unavailable')),timeoutMs);
  try{request=(dependencies.request??(local?https.request:http.request))({hostname:local?'localhost':'admin',port:local?3443:3001,path:requestPath,method:'GET',agent:false,maxHeaderSize:16384,headers:{Host:origin.host,Accept:pdf?'application/pdf':image?'image/webp':'application/json'}},incoming=>{
   response=incoming;const status=incoming.statusCode??0;
   if(status!==200){if(status===404)finish(null,new Response(null,{status:404}));else finish(new InternalAdminError(status));return;}
   const mime=incoming.headers['content-type']??'',encoding=incoming.headers['content-encoding'],length=incoming.headers['content-length'];
   if((pdf?mime!=='application/pdf':image?!['image/webp','video/mp4'].includes(mime):!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(mime))||(encoding!==undefined&&encoding!=='identity')||(length!==undefined&&(!/^\d+$/.test(length)||Number(length)>maxBytes))){finish(new Error('Internal response rejected'));return;}
   incoming.on('data',(chunk:Buffer)=>{if(settled)return;if(++parts>65536||(bytes+=chunk.length)>maxBytes){finish(new Error('Internal response rejected'));return;}chunks.push(chunk);});
   incoming.on('end',()=>{if(settled)return;if(length!==undefined&&Number(length)!==bytes){finish(new Error('Internal response rejected'));return;}finish(null,new Response(new Uint8Array(Buffer.concat(chunks,bytes)),{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}}));});
   incoming.on('error',()=>finish(new Error('Internal request unavailable')));
   incoming.on('aborted',()=>finish(new Error('Internal request unavailable')));
  });}catch{finish(new Error('Internal request unavailable'));return;}
  function finish(error:Error|null,result?:Response){if(settled)return;settled=true;clearTimeout(deadline);response?.destroy();request?.destroy();chunks.length=0;if(error)reject(error);else resolve(result!);}
  request.on('error',()=>finish(new Error('Internal request unavailable')));
  request.on('upgrade',(_incoming,socket)=>{socket.destroy();finish(new Error('Internal response rejected'));});request.end();
 }));
}
