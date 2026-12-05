import {RequestRejected} from "@cem/auth/http";
import {managementParticipations,currentAdministrator,participationReveal} from "../../../lib/setup-service";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export async function GET(request:Request){if(!await currentAdministrator())return new Response(null,{status:401,headers});try{return Response.json(await managementParticipations(new URL(request.url).searchParams,request),{headers});}catch(e){const status=e instanceof RequestRejected?e.status:503;return Response.json({error:status===429?"Çok fazla arama yapıldı; biraz sonra tekrar deneyin.":status===400?"Arama ifadesi geçersiz.":"Başvuru listesi alınamadı."},{status,headers});}}

export const POST=participationReveal;
