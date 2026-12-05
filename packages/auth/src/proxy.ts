import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { AccessDenied } from "./index";
export function proxySourceKey(headers:Headers,key:string):string {
  if(!/^[A-Za-z0-9_-]{43}$/.test(key))throw new AccessDenied();
  const supplied=headers.get("x-cem-proxy-key")??"",address=headers.get("x-cem-client-ip")??"";
  if(!/^[A-Za-z0-9_-]{43}$/.test(supplied)||!timingSafeEqual(Buffer.from(key),Buffer.from(supplied))||!isIP(address))throw new AccessDenied();
  return createHmac("sha256",key).update(`cem:source:v1:${address}`).digest("hex");
}
