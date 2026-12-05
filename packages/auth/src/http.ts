import { z } from "zod";
import { AccessDenied, ReauthenticationRequired, validPassword } from "./index";
import { securityEvent } from "./security-log";
import { strictJsonParse } from "@cem/core/security";

const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const setupSchemas={
  invitation:z.object({token,password:z.string().refine(validPassword)}).strict(),
  begin:z.object({token}).strict(),
  finish:z.object({token,otp:z.string().regex(/^\d{6}$/)}).strict()
};
export type SetupOperation=keyof typeof setupSchemas;
export class RequestRejected extends Error {constructor(public readonly status:number){super("Request rejected");}}
export function cmsFailureBody(error:unknown,fallback:string){return error instanceof ReauthenticationRequired?{error:"Hesabınızı güvenlik amacıyla tekrardan doğrulamanız gerekiyor.",code:"REAUTHENTICATION_REQUIRED",verifyUrl:"/yonetim#accountSecurity"}:{error:fallback};}
export function cmsFailureStatus(error:unknown):number {
  if(error instanceof AccessDenied)return 403;
  if(error instanceof RequestRejected)return error.status;
  if(error instanceof z.ZodError)return 400;
  if(error instanceof Error&&(["Content version conflict","Settings version conflict","Organisation version conflict"].includes(error.message)||("code" in error&&(error.code==="P2002"||error.code==="P2034"))))return 409;
  return 503;
}
export async function readSetupRequest(request:Request,adminOrigin:string,maxBytes=4096):Promise<unknown> {
  if(!Number.isInteger(maxBytes)||maxBytes<1||maxBytes>2097152)throw new Error("Invalid request size policy");
  const origin=new URL(adminOrigin);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw new Error("Invalid admin configuration");
  if(request.method!=="POST")throw new RequestRejected(405);
  if(request.headers.get("origin")!==origin.origin)throw new RequestRejected(403);
  const site=request.headers.get("sec-fetch-site");
  if(site&&site!=="same-origin")throw new RequestRejected(403);
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get("content-type")??""))throw new RequestRejected(415);
  if(request.headers.has("content-encoding"))throw new RequestRejected(415);
  const length=request.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))throw new RequestRejected(413);
  if(!request.body)throw new RequestRejected(400);
  const reader=request.body.getReader(),bytes=new Uint8Array(maxBytes);let size=0,reads=0,expired=false;
  const deadline=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{});},10000);
  try{
    while(true){const {done,value}=await reader.read();if(expired)throw new RequestRejected(408);if(done)break;if(++reads>65536||size+value.byteLength>maxBytes)throw new RequestRejected(413);bytes.set(value,size);size+=value.byteLength;}
    try{return strictJsonParse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,size)));}catch{throw new RequestRejected(400);}
  }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{clearTimeout(deadline);reader.releaseLock();}
}
type SetupHandlerOptions={adminOrigin:string;ready:()=>boolean;execute:(operation:SetupOperation,input:unknown,request:Request)=>Promise<unknown>};
// execute supplies trusted source identity, rate limiter and repository. Never take sourceKey from JSON.
export function createSetupHandler(options:SetupHandlerOptions) {
  return async(operation:SetupOperation,request:Request)=>{
    const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
    try{
      if(!options.ready())return Response.json({error:"Service unavailable"},{status:503,headers});
      const body=await readSetupRequest(request,options.adminOrigin);
      const schema=setupSchemas[operation];if(!schema)throw new RequestRejected(404);
      const parsed=schema.safeParse(body);if(!parsed.success)throw new RequestRejected(400);
      const result=await options.execute(operation,parsed.data,request);
      return Response.json(result,{headers});
    }catch(error){
      const status=error instanceof RequestRejected?error.status:error instanceof AccessDenied?403:503;
      if(status===403)securityEvent("SETUP_REJECTED",{route:"/api/setup/"+operation,status});
      return Response.json({error:status===503?"Service unavailable":"Request rejected"},{status,headers:{...headers,...(status===405?{Allow:"POST"}:{})}});
    }
  };
}
