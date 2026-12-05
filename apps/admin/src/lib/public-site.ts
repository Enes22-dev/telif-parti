export function publicSiteOrigin(){
  const url=new URL(process.env.CEM_PUBLIC_ORIGIN??"http://127.0.0.1:3000");
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.pathname!=="/"||url.search||url.hash)throw Error("Invalid public site origin");
  if(url.protocol!=="https:"&&!["127.0.0.1","localhost","[::1]"].includes(url.hostname))throw Error("HTTPS public site required");
  return url.origin;
}
