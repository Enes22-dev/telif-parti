import {parseEnv} from "node:util";
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const app=process.argv[2];
if(!["web","admin"].includes(app))throw new Error("Invalid application");
const appRoot=process.cwd();
const envFile=path.resolve(appRoot,"../..",".env");if(existsSync(envFile))for(const [key,value] of Object.entries(parseEnv(readFileSync(envFile,"utf8"))))if(process.env[key]===undefined&&value)process.env[key]=value;
if(path.basename(appRoot)!==app||path.basename(path.dirname(appRoot))!=="apps")throw new Error("Run through the application workspace start script");
const directory=path.join(appRoot,".next","standalone"),target=path.join(directory,"apps",app);
if(!existsSync(path.join(target,"server.js")))throw new Error("Run npm run build first");
mkdirSync(path.join(target,".next","static"),{recursive:true});
cpSync(path.join(appRoot,".next","static"),path.join(target,".next","static"),{recursive:true});
if(existsSync(path.join(appRoot,"public")))cpSync(path.join(appRoot,"public"),path.join(target,"public"),{recursive:true});
process.env.NODE_ENV="production";
process.env.HOSTNAME="127.0.0.1";
const panelPort=process.env.CEM_PANEL_PORT??"3001";if(!["3001","3002","3003"].includes(panelPort))throw Error("Invalid local panel port");process.env.PORT=app==="web"?"3000":panelPort;
process.chdir(directory);
// Run the generated server in this process so stopping the launcher stops it too.
await import(pathToFileURL(path.join(target,"server.js")).href);

if(app==="web"&&process.env.CEM_FORMS_ENABLED==="true")(await import("./forms-web.mjs")).startFormDeliveryWorker();
