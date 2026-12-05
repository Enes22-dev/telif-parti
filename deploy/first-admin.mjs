import {parseEnv} from 'node:util';
import {existsSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
// Uses existing audited bootstrap/enrollment operations. Never creates verified sessions.
export function administratorPrerequisites(env,mode='create'){
 if(!['create','invite'].includes(mode))throw Error('Invalid operation');
 const required=['DATABASE_URL','REDIS_URL','CEM_TOTP_ENCRYPTION_KEY','CEM_PROXY_KEY','CEM_PARTICIPATION_ENCRYPTION_KEY','CEM_ADMIN_ORIGIN'];
 if(mode==='invite')required.push('SMTP_HOST','SMTP_USER','SMTP_PASSWORD','SMTP_FROM');
 const missing=required.filter(k=>!env[k]);
 if(env.CEM_ADMIN_ORIGIN){try{const u=new URL(env.CEM_ADMIN_ORIGIN);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)missing.push('HTTPS_ADMIN_ORIGIN');}catch{missing.push('HTTPS_ADMIN_ORIGIN');}}
 if(mode==='invite'&&(env.CEM_ADMIN_AUTH_ENABLED!=='true'||env.CEM_SETUP_FLOW_CONFIRMED!=='true'))missing.push('VERIFIED_DEPLOYED_SETUP_FLOW');
 return missing;
}
export function administratorEmail(value){return z.string().trim().email().max(254).parse(value);}
async function main(){
 const mode=process.argv[2];if(process.argv.length!==3||!['--check','--create','--invite'].includes(mode))throw Error();
 if(existsSync('.env'))for(const [k,v]of Object.entries(parseEnv(readFileSync('.env','utf8'))))if(process.env[k]===undefined&&v)process.env[k]=v;
 const missing=administratorPrerequisites(process.env,mode==='--invite'?'invite':'create');
 if(missing.length){console.error('Missing prerequisites: '+missing.join(', '));process.exitCode=2;return;}
 if(mode==='--check'){console.log('Configuration fields present; database permissions, TLS, SMTP and enrollment still require real tests.');return;}
 let input='';for await(const chunk of process.stdin){input+=chunk.toString();if(Buffer.byteLength(input)>1024)throw Error();}
 const email=administratorEmail(input);
 const child=spawn(process.execPath,['--import','tsx','packages/db/src/operator.ts',mode==='--create'?'bootstrap-admin':'invite-admin'],{stdio:['pipe','inherit','inherit'],env:process.env,windowsHide:true});
 const timer=setTimeout(()=>child.kill(),120000);child.stdin.on('error',()=>{});child.stdin.end(email);
 await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error()));}).finally(()=>clearTimeout(timer));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('Administrator setup failed; no account, credential or private details printed.');process.exitCode=1;});
