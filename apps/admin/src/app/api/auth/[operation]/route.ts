import { authenticationHandler } from "../../../../lib/setup-service";
export const runtime="nodejs";
export async function POST(request:Request,{params}:{params:Promise<{operation:string}>}){
  const {operation}=await params;
  if(operation!=="login"&&operation!=="logout"&&operation!=="logout-all")return Response.json({error:"Request rejected"},{status:404,headers:{"Cache-Control":"no-store"}});
  return authenticationHandler(operation,request);
}
