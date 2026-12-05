import { publishedCentralEntries, publishedCentralSettings } from "../../../../lib/setup-service";
export const runtime="nodejs";
export async function GET(request:Request){
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  if(new URL(request.url).search)return Response.json({error:"Request rejected"},{status:400,headers});
  try{const [entries,settings]=await Promise.all([publishedCentralEntries(),publishedCentralSettings()]);return Response.json({entries,settings},{headers});}
  catch{return Response.json({error:"Service unavailable"},{status:503,headers});}
}
