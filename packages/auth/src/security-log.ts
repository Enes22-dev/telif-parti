// Structured security events for central log collection. Fields are a fixed
// allowlist: never email, password, OTP, token, cookie, raw IP or request body.
export const securityEvents=["AUTH_REJECTED","LOGOUT_REJECTED","SESSIONS_REVOKED","SETUP_REJECTED","MUTATION_REJECTED","UPLOAD_REJECTED","RATE_LIMITED"] as const;
export type SecurityEventName=typeof securityEvents[number];
export type SecurityEventFields={route:string;status:number;source?:string|null};
type Sink=(line:string)=>void;
let sink:Sink=line=>{process.stderr.write(line+"\n");};
export function setSecurityLogSink(next:Sink):void { sink=next; }
export function securityEventLine(event:SecurityEventName,fields:SecurityEventFields,now=new Date()):string {
  if(!securityEvents.includes(event))throw new Error("Unknown security event");
  const route=/^\/[a-z0-9/_-]{0,80}$/.test(fields.route)?fields.route:"/invalid";
  const status=Number.isInteger(fields.status)&&fields.status>=100&&fields.status<=599?fields.status:0;
  // Source is already an HMAC of the trusted proxy address; only a short prefix is kept for correlation.
  const source=typeof fields.source==="string"&&/^[a-f0-9]{64}$/.test(fields.source)?fields.source.slice(0,16):null;
  return JSON.stringify({type:"security",event,at:now.toISOString(),route,status,source});
}
export function securityEvent(event:SecurityEventName,fields:SecurityEventFields):void {
  try{sink(securityEventLine(event,fields));}catch{/* Logging failure never changes the access decision. */}
}
