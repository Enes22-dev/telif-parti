import { createBinaryUploadHandler,type UploadOptions } from "./binary-http";
import { createWorkloadGate } from "./workload";
export const documentUploadByteLimit=16*1024*1024;
export function createDocumentUploadHandler(options:UploadOptions){
  const handler=createBinaryUploadHandler(options,{limit:documentUploadByteLimit,timeout:10000,acceptsScope:scope=>scope==="central",mimes:["application/pdf"],error:"Belge dosyası yüklenemedi."}),gate=createWorkloadGate(2);
  return async(request:Request)=>{try{return await gate(()=>handler(request));}catch{return Response.json({error:"Belge yükleme hizmeti meşgul."},{status:503,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});}};
}

import { documentFileRejectSchema,documentFileLimit } from "@cem/core/documents";
import { readSetupRequest,cmsFailureStatus,RequestRejected } from "./http";
export function createDocumentReviewHandler(options:{adminOrigin:string;ready:()=>boolean;download:(request:Request,input:{id:string})=>Promise<Buffer>}){
  const gate=createWorkloadGate(2);
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"sandbox; default-src 'none'","X-Frame-Options":"DENY"};
  return async(request:Request)=>{
    try{return await gate(async()=>{
      if(!options.ready())throw new RequestRejected(503);
      const input=documentFileRejectSchema.parse(await readSetupRequest(request,options.adminOrigin));
      const bytes=await options.download(request,input);
      if(bytes.length<16||bytes.length>documentFileLimit)throw new RequestRejected(503);
      return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="review-${input.id}.pdf"`,"Content-Length":String(bytes.length)}});
    });}catch(error){return Response.json({error:"İnceleme dosyası indirilemedi."},{status:cmsFailureStatus(error),headers});}
  };
}
