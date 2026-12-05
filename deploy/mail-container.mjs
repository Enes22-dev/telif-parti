import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
try{
if(process.argv.length!==2)throw new Error("No arguments accepted");
const metadataBytes=readFileSync("/run/secrets/mail_config"),passwordBytes=readFileSync("/run/secrets/smtp_password");
if(metadataBytes.length>4096||passwordBytes.length>4096)throw new Error("Invalid SMTP configuration");
const metadata=JSON.parse(metadataBytes.toString("utf8"));
process.env.SMTP_HOST=metadata.host;process.env.SMTP_PORT=String(metadata.port);process.env.SMTP_USER=metadata.user;process.env.SMTP_FROM=metadata.from;
process.env.SMTP_PASSWORD=passwordBytes.toString("utf8");process.env.CEM_SETUP_FLOW_CONFIRMED=metadata.flowConfirmed===true?"true":"false";
const child=spawn("node",["deploy/container.mjs","operator","invite-admin"],{stdio:"inherit",env:process.env});
for(const signal of ["SIGTERM","SIGINT"])process.on(signal,()=>child.kill(signal));child.on("exit",code=>process.exit(code??1));
}catch{console.error("Private mail setup could not be read. No credentials are printed and no invitation was sent.");process.exitCode=1;}
