import { cmsMutation } from "../../../../lib/setup-service";
export const runtime="nodejs";
export async function POST(request:Request,{params}:{params:Promise<{operation:string}>}){
  const {operation}=await params;
  if(operation!=="content"&&operation!=="settings"&&operation!=="organisation"&&operation!=="document"&&operation!=="district")return Response.json({error:"Request rejected"},{status:404,headers:{"Cache-Control":"no-store"}});
  return cmsMutation(operation,request);
}
