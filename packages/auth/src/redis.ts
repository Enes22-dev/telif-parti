import { createHash } from "node:crypto";
import { createClient } from "@redis/client";
import type { RateLimiter } from "./index";

export const rateScript=`
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if count == 1 or ttl < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;
type RedisEvaluator={isReady:boolean;eval(script:string,options:{keys:string[];arguments:string[]}):Promise<unknown>};
export function createRedisLimiter(client:RedisEvaluator):RateLimiter {
  return {async consume(key,limit,windowSeconds){
    if(!/^(auth:(source|account)|setup:(source|token)|media:source|documents:(?:source|review)|workspace-pdf|forms:source|social:source|editor:source|editorial|panel-security|publication|pii-reveal|media-meta|participations):[a-f0-9]{64}$/.test(key)||!Number.isInteger(limit)||limit<1||limit>1000||!Number.isInteger(windowSeconds)||windowSeconds<1||windowSeconds>3600)throw new Error("Invalid rate policy");
    if(!client.isReady)throw new Error("Rate service unavailable");
    // Redis stores neither email addresses nor raw IP addresses/tokens.
    const storageKey=`cem:rate:v1:${createHash("sha256").update(`${key}:${limit}:${windowSeconds}`).digest("hex")}`;
    const result=await client.eval(rateScript,{keys:[storageKey],arguments:[String(windowSeconds)]});
    if(typeof result!=="number"||!Number.isSafeInteger(result)||result<1)throw new Error("Invalid rate service response");
    return result<=limit;
  }};
}
export function redisTransportAllowed(value:string,transport:string|undefined,production:boolean):boolean {
  try{
    const url=new URL(value);
    if(!["redis:","rediss:"].includes(url.protocol)||url.search||url.hash||!/^\/\d{1,2}$/.test(url.pathname)||!url.password)return false;
    const local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
    return url.protocol==="rediss:"||(!production&&local)||(transport==="private-compose"&&url.hostname==="redis"&&url.port==="6379"&&url.pathname==="/0"&&!url.username);
  }catch{return false;}
}
export function createRedisRateService(value:string,transport:string|undefined,production:boolean) {
  if(!redisTransportAllowed(value,transport,production))throw new Error("Redis requires TLS or the private Compose service");
  const client=createClient({url:value,disableOfflineQueue:true,commandsQueueMaxLength:64,commandOptions:{timeout:3000},socket:{connectTimeout:3000,reconnectStrategy:retries=>Math.min(200*(retries+1),3000)}});
  // Handle emitter errors without logging credentials or provider response details.
  client.on("error",()=>{});
  return {limiter:createRedisLimiter(client),async connect(){
    let deadline:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([client.connect(),new Promise<never>((_,reject)=>{deadline=setTimeout(()=>reject(new Error("Rate service unavailable")),5000);})]);}
    catch{if(client.isOpen)client.destroy();throw new Error("Rate service unavailable");}
    finally{if(deadline)clearTimeout(deadline);}
  },close(){if(client.isOpen)client.destroy();}};
}
