import {Resolver} from "node:dns/promises";
export type DomainResult="mail"|"invalid"|"unavailable";
export function validMailDomain(domain:unknown):domain is string{return typeof domain==="string"&&domain.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)&&!/[.](?:invalid|test|localhost|example|local|internal|home|lan)$/.test(domain)&&!["example.com","example.net","example.org"].includes(domain);}
export async function mailDomain(domain:string):Promise<DomainResult>{
 if(!validMailDomain(domain))return "invalid";
 const resolver=new Resolver({timeout:1500,tries:1});
 const timer=setTimeout(()=>resolver.cancel(),2500);
 try{const records=await resolver.resolveMx(domain);return records.some(r=>r.exchange&&r.exchange!==".")?"mail":"invalid";}catch(e){return ["ENODATA","ENOTFOUND"].includes((e as NodeJS.ErrnoException).code??"")?"invalid":"unavailable";}finally{clearTimeout(timer);resolver.cancel();}
}
