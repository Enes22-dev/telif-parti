import { AccessDenied } from "./index";
import { RequestRejected } from "./http";
import { securityEvent } from "./security-log";

export type UploadOptions={adminOrigin:string;ready:()=>boolean;authorize:(request:Request,scope:string)=>Promise<(bytes:Buffer,mime:string)=>Promise<unknown>>};
// Authorization finishes before the body is consumed; adapters must enforce proxy,
// rate, live account, exact scope and CSRF checks in authorize.
type UploadPolicy={limit:number;timeout:number;acceptsScope:(scope:string)=>boolean;mimes:readonly string[];error:string};
export function createBinaryUploadHandler(options:UploadOptions,policy:UploadPolicy){
  return async(request:Request)=>{
    const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
    try{
      if(!options.ready())throw new RequestRejected(503);
      const origin=new URL(options.adminOrigin);
      if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw new Error("Invalid configuration");
      if(request.method!=="POST")throw new RequestRejected(405);
      if(request.headers.get("origin")!==origin.origin)throw new RequestRejected(403);
      const site=request.headers.get("sec-fetch-site");if(site&&site!=="same-origin")throw new RequestRejected(403);
      const scope=request.headers.get("x-cem-scope")??"";
      if(!policy.acceptsScope(scope))throw new RequestRejected(400);
      const mime=request.headers.get("content-type")??"";
      if(!policy.mimes.includes(mime)||request.headers.has("content-encoding"))throw new RequestRejected(415);
      const length=request.headers.get("content-length");
      if(length!==null&&(!/^\d+$/.test(length)||Number(length)>policy.limit))throw new RequestRejected(413);
      const upload=await options.authorize(request,scope);
      if(!request.body)throw new RequestRejected(400);
      // Fixed backing buffer prevents millions of tiny chunks from growing an unbounded array.
      const reader=request.body.getReader(),bytes=Buffer.alloc(policy.limit);let size=0,reads=0;
      let expired=false;
      const deadline=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{});},policy.timeout);
      try{
        while(true){const {done,value}=await reader.read();if(expired)throw new RequestRejected(408);if(done)break;if(++reads>65536||size+value.byteLength>policy.limit)throw new RequestRejected(413);bytes.set(value,size);size+=value.byteLength;}
        if(!size)throw new RequestRejected(400);
      }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{clearTimeout(deadline);reader.releaseLock();}
      return Response.json(await upload(bytes.subarray(0,size),mime),{headers});
    }catch(error){
      const status=error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:503;
      if(status===403||status===429)securityEvent(status===429?"RATE_LIMITED":"UPLOAD_REJECTED",{route:new URL(request.url).pathname,status});
      return Response.json({error:policy.error},{status,headers:{...headers,...(status===405?{Allow:"POST"}:{})}});
    }
  };
}

