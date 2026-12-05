import { NextRequest, NextResponse } from "next/server";
import { publicAssetCachePolicy,allowedHost, contentSecurityPolicy, securityHeaders, perimeterStatus } from "@cem/core/security";
import { provinceForHost } from "@cem/core/organisation";
export function proxy(request: NextRequest) {
  const origin = process.env.CEM_PUBLIC_ORIGIN ?? "http://127.0.0.1:3000";
  const denied=perimeterStatus(request.nextUrl.pathname,request.method);
  const nonce = crypto.randomUUID().replaceAll("-", "");
  let baseCsp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development", process.env.CEM_HTTPS_ENABLED === "true");
  if(process.env.CEM_TURNSTILE_ENABLED==='true')baseCsp=baseCsp.replace("frame-src 'none'","frame-src https://challenges.cloudflare.com").replace("connect-src 'self'","connect-src 'self' https://challenges.cloudflare.com");
  // Only the public contact route embeds the fixed Google Maps origin.
  const csp = request.nextUrl.pathname === "/iletisim" ? baseCsp.replace(/frame-src [^;]+/, "frame-src https://www.google.com"+(process.env.CEM_TURNSTILE_ENABLED==='true'?" https://challenges.cloudflare.com":"")) : baseCsp;
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);headers.set("x-cem-path",request.nextUrl.pathname);
  headers.set("Content-Security-Policy", csp);
  headers.delete("x-cem-province");
  const province=provinceForHost(request.headers.get("host"),process.env.CEM_PROVINCE_CODES);
  if(province)headers.set("x-cem-province",province.code);
  const validHost = !!province||allowedHost(request.headers.get("host"), origin, 3000);
  const destination=request.nextUrl.clone();
  if(province&&destination.pathname==="/")destination.pathname=`/teskilatlar/${province.slug}`;
  const response = denied?new NextResponse("Request rejected",{status:denied}):!validHost?new NextResponse("Unknown site",{status:421}):province&&request.nextUrl.pathname==="/"?NextResponse.rewrite(destination,{request:{headers}}):NextResponse.next({request:{headers}});
  response.headers.set("Content-Security-Policy", csp);
  for (const [key, value] of Object.entries(securityHeaders(false, process.env.CEM_HTTPS_ENABLED === "true"))) response.headers.set(key, value);
  if(request.nextUrl.pathname === "/iletisim"||process.env.CEM_TURNSTILE_ENABLED==='true')response.headers.set("Cross-Origin-Embedder-Policy","unsafe-none");
  response.headers.set("Cache-Control", publicAssetCachePolicy(request.nextUrl.pathname));
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };

