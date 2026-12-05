import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const directory=path.join(root,'.local-data','local-admin');
const file=name=>path.join(directory,name);
const secret=name=>readFileSync(file(name),'utf8').trim();
const command=process.argv[2];
export function localEnvironment(){
  return {...process.env,NODE_EXTRA_CA_CERTS:file('certs/ca.crt'),DATABASE_URL:`postgresql://cem_runtime:${secret('db-app.private')}@127.0.0.1:15432/cem?sslmode=disable`,REDIS_URL:`rediss://:${secret('redis.private')}@localhost:16379/0`,CEM_SOCIAL_MANAGED:'true',CEM_SOCIAL_ENCRYPTION_KEY:secret('social-key.private'),CEM_SOCIAL_DATABASE_URL:'postgresql://cem_social_worker:'+secret('social-db.private')+'@127.0.0.1:15432/cem?sslmode=disable',CEM_HSTS_SECONDS:'300',CEM_PUBLICATION_GUARD:'true',CEM_AUDIT_ENCRYPTION_KEY:secret('audit-key.private'),CEM_TOTP_ENCRYPTION_KEY:secret('totp.private'),CEM_PROXY_KEY:secret('proxy.private'),CEM_PARTICIPATION_ENCRYPTION_KEY:secret('participation.private'),CEM_ADMIN_ORIGIN:'https://localhost:3443',CEM_PUBLIC_ORIGIN:'http://127.0.0.1:3000',CEM_ADMIN_AUTH_ENABLED:'true',CEM_ADMIN_DESIGN_PREVIEW:'false',CEM_HTTPS_ENABLED:'true',CEM_FORMS_ENABLED:'false',CEM_BANNER_PREVIEW_ROOT:path.join(root,'.local-data','banner-preview'),CEM_MEDIA_ROOT:file('media'),CEM_DOCUMENT_ROOT:file('documents'),SMTP_HOST:'localhost',SMTP_PORT:'465',SMTP_USER:'cem-local',SMTP_PASSWORD:secret('smtp.private'),SMTP_FROM:'local-admin@example.test',CEM_LOCAL_ADMIN_DIR:directory.replaceAll('\\','/')};
}
export function prepareLocal(){
 mkdirSync(directory,{recursive:true,mode:0o700});mkdirSync(file('certs'),{recursive:true,mode:0o700});for(const n of ['media','documents'])mkdirSync(file(n),{recursive:true,mode:0o700});
 for(const name of ['audit-key','db-owner','db-app','redis','totp','proxy','participation','smtp','social-key','social-db'])if(!existsSync(file(name+'.private')))writeFileSync(file(name+'.private'),randomBytes(32).toString('base64url'),{flag:'wx',mode:0o600});
 if(!existsSync(file('mail-auth.private')))writeFileSync(file('mail-auth.private'),'cem-local:'+secret('smtp.private')+'\n',{flag:'wx',mode:0o600});
 const openssl=process.env.CEM_OPENSSL_PATH??'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
 const run=args=>execFileSync(openssl,args,{stdio:'ignore',windowsHide:true});
 if(!existsSync(file('certs/ca.crt')))run(['req','-x509','-newkey','rsa:3072','-noenc','-keyout',file('certs/ca.key'),'-out',file('certs/ca.crt'),'-days','365','-subj','/CN=DENEME Local Development CA','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign']);
 if(!existsSync(file('certs/localhost.crt'))){
 run(['req','-new','-newkey','rsa:3072','-noenc','-keyout',file('certs/localhost.key'),'-out',file('certs/localhost.csr'),'-subj','/CN=localhost']);
 writeFileSync(file('certs/server.ext'),'subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n');
 run(['x509','-req','-in',file('certs/localhost.csr'),'-CA',file('certs/ca.crt'),'-CAkey',file('certs/ca.key'),'-CAcreateserial','-out',file('certs/localhost.crt'),'-days','90','-extfile',file('certs/server.ext')]);}
 if(!existsSync(file('certs/portals.crt'))){run(['req','-new','-newkey','rsa:3072','-noenc','-keyout',file('certs/portals.key'),'-out',file('certs/portals.csr'),'-subj','/CN=localhost']);writeFileSync(file('certs/portals.ext'),'subjectAltName=DNS:localhost,DNS:author.localhost,DNS:mod.localhost,IP:127.0.0.1\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n');run(['x509','-req','-in',file('certs/portals.csr'),'-CA',file('certs/ca.crt'),'-CAkey',file('certs/ca.key'),'-CAcreateserial','-out',file('certs/portals.crt'),'-days','90','-extfile',file('certs/portals.ext')]);}
 const q=v=>v.replaceAll('\\','/');
 let proxy='{\n admin off\n persist_config off\n auto_https off\n}\n';for(const [host,port] of [['localhost',3001],['author.localhost',3002],['mod.localhost',3003]])proxy+=`https://${host}:3443 {\n bind 127.0.0.1\n tls "${q(file('certs/portals.crt'))}" "${q(file('certs/portals.key'))}"\n reverse_proxy 127.0.0.1:${port} {\n header_up Host ${host}:3443\n header_up X-Cem-Proxy-Key ${secret('proxy.private')}\n header_up X-Cem-Client-IP {remote_host}\n }\n}\n`;// Public site behind the proxy like production, so forms get the signed client IP header.
 proxy+=`http://127.0.0.1:3080 {
 bind 127.0.0.1
 reverse_proxy 127.0.0.1:3000 {
 header_up Host 127.0.0.1:3080
 header_up X-Cem-Proxy-Key ${secret('proxy.private')}
 header_up X-Cem-Client-IP {remote_host}
 }
}
`;writeFileSync(file('Caddyfile'),proxy,{mode:0o600});
}
async function main(){
 if(command==='prepare'){prepareLocal();console.log('Local-only certificates and independent secrets prepared; no values printed.');return;}
 if(command==='start-web'){const env={...process.env,NODE_EXTRA_CA_CERTS:file('certs/ca.crt'),CEM_CONTENT_MODE:'preview',CEM_LOCAL_PUBLIC_BRIDGE:'true',CEM_SOCIAL_MANAGED:'true',CEM_ADMIN_AUTH_ENABLED:'false',CEM_ADMIN_ORIGIN:'https://localhost:3443',CEM_PUBLIC_ORIGIN:'http://127.0.0.1:3000',CEM_BANNER_PREVIEW_ROOT:path.join(root,'.local-data/banner-preview')};const child=spawn(process.execPath,[path.join(root,'deploy/start-local.mjs'),'web'],{cwd:path.join(root,'apps/web'),env,stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exitCode=code??1);return;}
 const env=localEnvironment();
 if(command==='start-web-forms'){
  // Local only: live-mode public site with the real form pipeline (dedicated least-privilege cem_intake
  // role, encrypted records, Mailpit SMTP). The web process gets no admin keys or runtime DB URL.
  if(!existsSync(file('intake.private')))writeFileSync(file('intake.private'),randomBytes(32).toString('base64url'),{flag:'wx',mode:0o600});
  const owner=`postgresql://cem_migrator:${secret('db-owner.private')}@127.0.0.1:15432/cem?sslmode=disable`,intake=`postgresql://cem_intake:${secret('intake.private')}@127.0.0.1:15432/cem?sslmode=disable`;
  const {configureFormRole}=await import('./provision-forms.mjs');await configureFormRole({CEM_FORMS_ENABLED:'true',DATABASE_URL:owner,CEM_FORMS_DATABASE_URL:intake});
  const webEnv={...env,CEM_CONTENT_MODE:'live',CEM_CONTENT_ENDPOINT:'http://admin:3001/api/public/content',CEM_LOCAL_PUBLIC_BRIDGE:'true',CEM_ADMIN_ORIGIN:'https://localhost:3443',CEM_PUBLIC_ORIGIN:'http://127.0.0.1:3080',CEM_ADMIN_AUTH_ENABLED:'false',CEM_FORMS_ENABLED:'true',CEM_FORMS_DATABASE_URL:intake,CEM_FORM_RECEIVER:'basvuru@denemeparti.test'};
  for(const key of ['DATABASE_URL','CEM_SOCIAL_DATABASE_URL','CEM_SOCIAL_ENCRYPTION_KEY','CEM_AUDIT_ENCRYPTION_KEY','CEM_TOTP_ENCRYPTION_KEY','CEM_BANNER_PREVIEW_ROOT','CEM_MEDIA_ROOT','CEM_DOCUMENT_ROOT'])delete webEnv[key];
  const child=spawn(process.execPath,[path.join(root,'deploy/start-local.mjs'),'web'],{cwd:path.join(root,'apps/web'),env:webEnv,stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exitCode=code??1);
  const {startFormDeliveryWorker}=await import('./forms-web.mjs');setTimeout(()=>startFormDeliveryWorker(webEnv),5000);return;
 }
 if(command==='start-proxy'){
 const executable=process.env.CEM_CADDY_PATH??path.join(root,'.local-data/caddy-validation/caddy.exe');
 const child=spawn(executable,['run','--config',file('Caddyfile'),'--adapter','caddyfile'],{cwd:root,env,stdio:'inherit',windowsHide:true});child.on('error',()=>{console.error('Verified local Caddy executable required.');process.exitCode=1;});child.on('exit',code=>process.exitCode=code??1);return;
 }
 if(command==='up'){execFileSync('docker',['compose','-f',path.join(root,'deploy/local-admin.compose.yml'),'up','-d','--wait'],{cwd:root,env,stdio:'inherit',windowsHide:true});return;}
 if(['start-admin','start-author','start-moderator'].includes(command)){
   const portal=command==='start-author'?'author':command==='start-moderator'?'moderator':'management';env.CEM_PANEL_PORTAL=portal;env.CEM_PANEL_PORT=portal==='author'?'3002':portal==='moderator'?'3003':'3001';env.CEM_ADMIN_ORIGIN='https://'+(portal==='author'?'author.localhost':portal==='moderator'?'mod.localhost':'localhost')+':3443';
 const child=spawn(process.execPath,[path.join(root,'deploy/start-local.mjs'),'admin'],{cwd:path.join(root,'apps/admin'),env,stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exitCode=code??1);return;}
 if(command==='migrate'){
 const ownerEnv={...env,DATABASE_URL:`postgresql://cem_migrator:${secret('db-owner.private')}@127.0.0.1:15432/cem?sslmode=disable`};
 execFileSync(process.execPath,[path.join(root,'node_modules/prisma/build/index.js'),'migrate','deploy','--config',path.join(root,'packages/db/prisma.config.ts')],{cwd:root,env:ownerEnv,stdio:'inherit',windowsHide:true});
 execFileSync('docker',['compose','-f',path.join(root,'deploy/local-admin.compose.yml'),'exec','-T','postgres','psql','-v','ON_ERROR_STOP=1','-U','cem_migrator','-d','cem'],{cwd:root,env,input:readFileSync(path.join(root,'deploy/grants.sql')),stdio:['pipe','inherit','inherit'],windowsHide:true});return;
 }
 throw Error('Allowed: prepare, up, migrate, start-admin, start-proxy, start-web, start-web-forms, start-author, start-moderator');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('Local setup failed; no credential values printed.');process.exitCode=1;});

