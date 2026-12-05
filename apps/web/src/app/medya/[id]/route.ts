import { z } from "zod";
import { getInternalAdmin } from "../../../lib/internal-admin";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  const parsed=z.string().uuid().safeParse((await params).id);if(!parsed.success)return new Response(null,{status:404,headers});
  try{
    const origin=new URL(process.env.CEM_ADMIN_ORIGIN??"");if(origin.protocol!=="https:")throw new Error("Unavailable");
    const response=await getInternalAdmin(`/api/public/media/${parsed.data}`,origin.origin);
    if(response.status===404)return new Response(null,{status:404,headers});
    if(!response.ok||!["image/webp","video/mp4"].includes(response.headers.get("content-type")??"")||!response.body)throw new Error("Unavailable");
    const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>50*1024*1024)throw new Error("Oversized");chunks.push(value);}}
    catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
    return new Response(new Uint8Array(Buffer.concat(chunks)),{headers:{...headers,"Content-Type":response.headers.get("content-type")!}});
  }catch{return new Response(null,{status:503,headers});}
}
