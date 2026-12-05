import {pathToFileURL} from 'node:url';
import {isIP} from 'node:net';
// Produces a reviewable template only. It never calls a provider or changes DNS.
export function wafPlan(publicDomain,adminDomain,portalDomains=[]){
 const valid=v=>typeof v==='string'&&v.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v);
 if(!valid(publicDomain)||!valid(adminDomain)||publicDomain===adminDomain||!Array.isArray(portalDomains)||portalDomains.length>2||portalDomains.some(d=>!valid(d))||new Set([publicDomain,adminDomain,...portalDomains]).size!==2+portalDomains.length)throw Error('Two distinct DNS hostnames required');
 const hosts=`http.host in {${[publicDomain,adminDomain,...portalDomains].map(d=>'"'+d+'"').join(' ')}}`;
 return {name:'Cem perimeter',description:'Scoped rules; enable provider managed WAF separately',kind:'zone',phase:'http_request_firewall_custom',rules:[
 {description:'Deny unsupported HTTP methods',expression:`(${hosts}) and not http.request.method in {"GET" "HEAD" "POST" "PUT" "PATCH" "DELETE" "OPTIONS"}`,action:'block',enabled:true},
 {description:'Deny private project paths',expression:`(${hosts}) and (http.request.uri.path eq "/.env" or starts_with(http.request.uri.path,"/.env.") or http.request.uri.path eq "/.git" or starts_with(http.request.uri.path,"/.git/") or starts_with(http.request.uri.path,"/.local-data/") or starts_with(http.request.uri.path,"/deploy/") or starts_with(http.request.uri.path,"/api/internal/"))`,action:'block',enabled:true}
 ]};
}
const hostname=v=>typeof v==='string'&&v.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v);
// Accepts a single IPv4/IPv6 address or CIDR. Rejects anything that could alter a rule expression.
const network=v=>{if(typeof v!=='string'||v.length>49)return false;const [address,prefix,...rest]=v.split('/');const family=isIP(address);if(!family||rest.length)return false;if(prefix===undefined)return true;if(!/^\d{1,3}$/.test(prefix))return false;const n=Number(prefix);return family===4?n>=8&&n<=32:n>=16&&n<=128;};
// Panel-only edge template: country/IP gate plus login rate limit. The origin IP allowlist,
// Access JWT check and Redis login limits stay authoritative; this layer only reduces load.
export function panelEdgePlan(panelDomains,{countries=['TR'],allowIps=[],requestsPerPeriod=5,period=10}={}){
 if(!Array.isArray(panelDomains)||!panelDomains.length||panelDomains.length>3||panelDomains.some(d=>!hostname(d))||new Set(panelDomains).size!==panelDomains.length)throw Error('One to three distinct panel hostnames required');
 if(!Array.isArray(countries)||!countries.length||countries.length>10||countries.some(c=>typeof c!=='string'||!/^[A-Z]{2}$/.test(c))||new Set(countries).size!==countries.length)throw Error('Country codes must be distinct ISO alpha-2');
 if(!Array.isArray(allowIps)||allowIps.length>64||allowIps.some(ip=>!network(ip))||new Set(allowIps).size!==allowIps.length)throw Error('Invalid IP/CIDR allowlist');
 if(!Number.isInteger(requestsPerPeriod)||requestsPerPeriod<1||requestsPerPeriod>100||![10,60,120,300,600,3600].includes(period))throw Error('Invalid rate limit');
 const hosts=`http.host in {${panelDomains.map(d=>'"'+d+'"').join(' ')}}`;
 const permitted=[`ip.src.country in {${countries.map(c=>'"'+c+'"').join(' ')}}`,...(allowIps.length?[`ip.src in {${allowIps.join(' ')}}`]:[])].join(' or ');
 return {
  custom:{phase:'http_request_firewall_custom',rules:[{description:'Panel only from approved countries or IPs',expression:`(${hosts}) and not (${permitted})`,action:'block',enabled:true}]},
  rateLimit:{phase:'http_ratelimit',note:'Free plan offers a 10 second period/mitigation; verify plan options on setup day.',rules:[{description:'Panel login rate limit',expression:`(${hosts}) and http.request.uri.path eq "/api/auth/login" and http.request.method eq "POST"`,action:'block',enabled:true,ratelimit:{characteristics:['ip.src','cf.colo.id'],period,requests_per_period:requestsPerPeriod,mitigation_timeout:period}}]}
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{const args=process.argv.slice(2);if(args[0]==='panel'){const ips=args.filter(a=>a.startsWith('--ip=')).map(a=>a.slice(5)),domains=args.slice(1).filter(a=>!a.startsWith('--'));console.log(JSON.stringify(panelEdgePlan(domains,{allowIps:ips}),null,2));}else{if(args.length<2||args.length>4)throw Error();console.log(JSON.stringify(wafPlan(args[0],args[1],args.slice(2)),null,2));}}catch{console.error('Usage: node deploy/waf-plan.mjs public.example.org admin.example.org [portal...]\n       node deploy/waf-plan.mjs panel yonetim.example.org [yazar... mod...] [--ip=CIDR ...]');process.exitCode=1;}}
