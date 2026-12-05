import { createBinaryUploadHandler,type UploadOptions } from "./binary-http";
import { createWorkloadGate } from "./workload";
export const uploadByteLimit=50*1024*1024;
export function createMediaUploadHandler(options:UploadOptions){
  const handler=createBinaryUploadHandler(options,{limit:uploadByteLimit,timeout:10000,acceptsScope:scope=>/^(central|il:(?:0[1-9]|[1-7][0-9]|8[01]))$/.test(scope),mimes:["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime","video/webm","video/x-matroska","video/x-msvideo"],error:"Görsel yüklenemedi."}),gate=createWorkloadGate(2);
  return async(request:Request)=>{try{return await gate(()=>handler(request));}catch{return Response.json({error:"Görsel yükleme hizmeti meşgul."},{status:503,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});}};
}
