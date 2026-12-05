import { NextRequest, NextResponse } from "next/server";
import { allowedHost, contentSecurityPolicy, securityHeaders, perimeterStatus } from "@cem/core/security";
import {proxySourceKey} from '@cem/auth/proxy';
import {createDatabase} from '@cem/db/client';
import {validateAccessJwt} from '@cem/auth/access';
import {panelIpPermitted} from '@cem/db/panel-security';
let policyDb:ReturnType<typeof createDatabase>|undefined;
export async function proxy(request: NextRequest) {
  const denied=perimeterStatus(request.nextUrl.pathname,request.method);
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development", process.env.CEM_HTTPS_ENABLED === "true");
  const headers = new Headers(request.headers);
  headers.delete('x-cem-access-email');headers.set("x-nonce", nonce); headers.set("Content-Security-Policy", csp);
  const valid = allowedHost(request.headers.get("host"), process.env.CEM_ADMIN_ORIGIN ?? "http://127.0.0.1:3001", 3001);
  let access=0;if(valid&&!request.nextUrl.pathname.startsWith('/api/public/')&&request.nextUrl.pathname!=='/healthz'){try{proxySourceKey(request.headers,process.env.CEM_PROXY_KEY??'');if(process.env.CEM_ACCESS_REQUIRED==='true'){const email=await validateAccessJwt(request.headers.get('cf-access-jwt-assertion'),process.env.CEM_ACCESS_ISSUER??'',process.env.CEM_ACCESS_AUD??'');headers.set('x-cem-access-email',email);}
 policyDb??=createDatabase();if(!await panelIpPermitted(policyDb,request.headers.get('x-cem-client-ip')??''))access=403;}catch{access=503;}}
  const response = access?new NextResponse('Access restricted',{status:access}):denied ? new NextResponse("Request rejected",{status:denied}) : valid ? NextResponse.next({ request: { headers } }) : new NextResponse("Unknown site", {status:421});
  response.headers.set("Content-Security-Policy", csp);
  for (const [key,value] of Object.entries(securityHeaders(true, process.env.CEM_HTTPS_ENABLED === "true"))) response.headers.set(key,value);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
export const config = {matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};

