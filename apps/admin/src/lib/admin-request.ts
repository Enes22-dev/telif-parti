import {bannerTransformSchema,type BannerTransform} from "@cem/core/banners";
const paths=["/api/publication","/api/media/meta","/api/editorial","/api/panel-security","/api/auth/login","/api/auth/logout","/api/auth/logout-all","/api/setup/invitation","/api/setup/begin","/api/setup/finish","/api/cms/content","/api/cms/settings","/api/cms/organisation","/api/cms/document","/api/cms/district","/api/media/remove","/api/document-files/remove","/api/document-files/reject"] as const;
type AdminPath=typeof paths[number];
export class AdminRequestError extends Error {
  constructor(public readonly reason:"input"|"http"|"timeout"|"network"|"response",public readonly status:number|null=null,public readonly reauthentication=false){super("Administrator request failed");}
}
type Dependencies={transform?:BannerTransform;title?:string;gallery?:boolean;fetch:typeof fetch;csrf:string;timeoutMs:number;signal:AbortSignal};
function csrfToken(dependencies:Partial<Dependencies>){return dependencies.csrf??(typeof document==="undefined"?"":document.cookie.split("; ").find(value=>value.startsWith("__Host-cem-csrf="))?.split("=")[1]??"");}
async function execute(path:string,options:RequestInit,dependencies:Partial<Dependencies>):Promise<unknown>{
  const timeoutMs=dependencies.timeoutMs??15000;
  const maximumTimeout=options.body instanceof Blob&&options.body.type.startsWith('video/')?150000:15000;
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>maximumTimeout)throw new AdminRequestError("response");
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),timeoutMs);
  const signal=dependencies.signal?AbortSignal.any([controller.signal,dependencies.signal]):controller.signal;
  const aborted=()=>new AdminRequestError(dependencies.signal?.aborted?"network":"timeout");
  try{
    if(signal.aborted)throw aborted();
    const response=await (dependencies.fetch??fetch)(path,{...options,credentials:"same-origin",cache:"no-store",redirect:"error",signal});
    if(!response.ok){const reauthentication=response.status===403&&response.headers.get("x-cem-reauthentication")==="required";void response.body?.cancel().catch(()=>{});if(reauthentication&&typeof window!=="undefined")window.dispatchEvent(new Event("cem-reauthentication-required"));throw new AdminRequestError("http",response.status,reauthentication);}
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get("content-type")??"")||!response.body){void response.body?.cancel().catch(()=>{});throw new AdminRequestError("response");}
    const reader=response.body.getReader(),bytes=new Uint8Array(65536);let size=0,reads=0;
    const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener("abort",abort,{once:true});
    try{
      if(signal.aborted)throw aborted();
      while(true){const {done,value}=await reader.read();if(signal.aborted)throw aborted();if(done)break;if(++reads>65536||size+value.byteLength>bytes.length)throw new AdminRequestError("response");bytes.set(value,size);size+=value.byteLength;}
      try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,size)));}catch{throw new AdminRequestError("response");}
    }catch(error){void reader.cancel().catch(()=>{});throw error;}finally{signal.removeEventListener("abort",abort);reader.releaseLock();}
  }catch(error){if(error instanceof AdminRequestError)throw error;throw new AdminRequestError(signal.aborted?(dependencies.signal?.aborted?"network":"timeout"):"network");}finally{clearTimeout(deadline);}
}
export async function requestAdminJson(path:AdminPath,input:unknown,dependencies:Partial<Dependencies>={}):Promise<unknown>{
  if(!paths.includes(path))throw new AdminRequestError("response");
  let body:string|undefined;
  try{body=JSON.stringify(input);}catch{throw new AdminRequestError("input");}
  const limit=path==="/api/cms/settings"?131072:path.startsWith("/api/cms/")?65536:4096;
  if(typeof body!=="string"||new TextEncoder().encode(body).length>limit)throw new AdminRequestError("input");
  return execute(path,{method:"POST",headers:{"Content-Type":"application/json","X-Cem-CSRF":csrfToken(dependencies)},body},dependencies);
}
export async function requestAdminUpload(path:"/api/media"|"/api/document-files",scope:string,file:Blob,dependencies:Partial<Dependencies>={}):Promise<unknown>{
  if(!["/api/media","/api/document-files"].includes(path)||!/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/.test(scope)||!(file instanceof Blob))throw new AdminRequestError("input");
  const pdf=path==="/api/document-files",limit=(pdf?16:file.type.startsWith('video/')?50:10)*1024*1024;
  if(file.size<1||file.size>limit||(pdf?(scope!=="central"||file.type!=="application/pdf"):!["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime","video/webm","video/x-matroska","video/x-msvideo"].includes(file.type)))throw new AdminRequestError("input");
  return execute(path,{method:"POST",headers:{"Content-Type":file.type,"X-Cem-CSRF":csrfToken(dependencies),"X-Cem-Scope":scope,...(dependencies.transform?{"X-Cem-Image-Transform":JSON.stringify(bannerTransformSchema.parse(dependencies.transform))}:{}),...(!pdf&&dependencies.title!==undefined?{"X-Cem-Title":encodeURIComponent(dependencies.title.slice(0,160))}:{}),...(!pdf&&dependencies.gallery?{"X-Cem-Gallery":"true"}:{})},body:file},file.type.startsWith('video/')?{...dependencies,timeoutMs:150000}:dependencies);
}
export async function requestAdminLibrary(path:"/api/media/library"|"/api/document-files/library",scope?:string,dependencies:Partial<Dependencies>&{after?:string}={}):Promise<unknown>{
  if(!["/api/media/library","/api/document-files/library"].includes(path))throw new AdminRequestError("input");
  if(path==="/api/media/library"?!scope||!/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/.test(scope):scope!==undefined)throw new AdminRequestError("input");
  if(dependencies.after!==undefined&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(dependencies.after))throw new AdminRequestError("input");
  const query=new URLSearchParams();if(scope)query.set("scope",scope);if(dependencies.after)query.set("after",dependencies.after);
  return execute(query.size?`${path}?${query}`:path,{method:"GET"},{...dependencies,timeoutMs:dependencies.timeoutMs??5000});
}
export function adminRequestMessage(error:unknown,fallback:string):string {
  if(error instanceof AdminRequestError&&error.reauthentication)return "Hesabınızı güvenlik amacıyla tekrardan doğrulamanız gerekiyor.";
  if(error instanceof AdminRequestError&&error.reason==="input")return "Gönderilecek alanlar izin verilen boyutu aşıyor. Bilgilerinizi kısaltıp tekrar kontrol edin.";
  if(error instanceof AdminRequestError&&error.reason==="timeout")return "İstek süresi doldu. İşlem sunucuda tamamlanmış olabilir; bilgilerinizi koruyup güncel kaydı kontrol edin.";
  if(error instanceof AdminRequestError&&error.reason==="response")return "Sunucudan beklenmeyen yanıt alındı. Bilgilerinizi koruyup kayıt durumunu kontrol edin.";
  return fallback;
}

export async function requestDocumentReview(id:string,dependencies:Partial<Dependencies>={}):Promise<Blob>{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new AdminRequestError("input");
  const timeoutMs=dependencies.timeoutMs??15000;
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw new AdminRequestError("input");
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),timeoutMs);
  const signal=dependencies.signal?AbortSignal.any([controller.signal,dependencies.signal]):controller.signal;
  try{
    const response=await (dependencies.fetch??fetch)("/api/document-files/review",{method:"POST",headers:{"Content-Type":"application/json","X-Cem-CSRF":csrfToken(dependencies)},body:JSON.stringify({id}),credentials:"same-origin",cache:"no-store",redirect:"error",signal});
    if(!response.ok){void response.body?.cancel().catch(()=>{});throw new AdminRequestError("http",response.status);}
    const length=response.headers.get("content-length")??"";
    if(response.headers.get("content-type")!=="application/octet-stream"||response.headers.get("content-disposition")!==`attachment; filename="review-${id}.pdf"`||!/^\d+$/.test(length)||Number(length)<16||Number(length)>16*1024*1024||!response.body){void response.body?.cancel().catch(()=>{});throw new AdminRequestError("response");}
    const reader=response.body.getReader(),bytes=new Uint8Array(Number(length));let size=0,reads=0;
    const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener("abort",abort,{once:true});
    try{
      if(signal.aborted)throw new AdminRequestError("timeout");
      while(true){const {done,value}=await reader.read();if(signal.aborted)throw new AdminRequestError("timeout");if(done)break;if(++reads>65536||size+value.byteLength>bytes.length)throw new AdminRequestError("response");bytes.set(value,size);size+=value.byteLength;}
      if(size!==bytes.length)throw new AdminRequestError("response");
      return new Blob([bytes],{type:"application/octet-stream"});
    }catch(error){void reader.cancel().catch(()=>{});throw error;}finally{signal.removeEventListener("abort",abort);reader.releaseLock();}
  }catch(error){if(error instanceof AdminRequestError)throw error;throw new AdminRequestError(signal.aborted?"timeout":"network");}finally{clearTimeout(deadline);}
}
