import domains from "./province-domains.json" with {type:"json"};
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
export function validateProvinceConfiguration(codes="",hosts=""){
  if(typeof codes!=="string"||typeof hosts!=="string"||codes.length>242||hosts.length>4096)throw new Error("Invalid province configuration");
  const selected=codes?codes.split(","):[],names=hosts?hosts.split(" "):[];
  if(new Set(selected).size!==selected.length||new Set(names).size!==names.length||selected.some(code=>!Object.hasOwn(domains,code))||names.some(host=>!Object.values(domains).includes(host)))throw new Error("Invalid province configuration");
  const expected=selected.map(code=>domains[code]);
  if(expected.length!==names.length||expected.some(host=>!names.includes(host)))throw new Error("Province codes and domains must match");
  return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{const env=parseEnv(readFileSync(new URL("./.env",import.meta.url),"utf8"));validateProvinceConfiguration(env.PROVINCE_CODES,env.PROVINCE_DOMAINS);console.log("Province configuration validated; DNS/TLS not tested.");}
  catch{console.error("Province configuration rejected. Codes and canonical domains must match.");process.exitCode=1;}
}
