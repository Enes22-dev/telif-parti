// There is deliberately no shared live DB or default credential.
export function requireDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("Project database is not configured");
  const parsed = new URL(value);
  if (!["postgresql:", "postgres:"].includes(parsed.protocol)) throw new Error("PostgreSQL URL required");
  return value;
}
export function databaseTransportAllowed(value:string,transport:string|undefined,production:boolean):boolean {
  try{
    const parsed=new URL(value);
    if(!["postgresql:","postgres:"].includes(parsed.protocol))return false;
    const keys=[...parsed.searchParams.keys()];if(new Set(keys).size!==keys.length)return false;
    if(!production||["127.0.0.1","localhost","[::1]"].includes(parsed.hostname))return true;
    return parsed.searchParams.get("sslmode")==="verify-full"||(transport==="private-compose"&&parsed.hostname==="postgres"&&parsed.port==="5432"&&parsed.searchParams.get("sslmode")==="disable");
  }catch{return false;}
}
