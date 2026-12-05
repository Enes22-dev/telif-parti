import { lstat,realpath,writeFile,unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function validateMailInput(value){
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).some(key=>!["host","port","user","password","from","flowConfirmed"].includes(key)))throw new Error("Invalid mail configuration");
  if(typeof value.host!=="string"||!/^[A-Za-z0-9.-]{1,253}$/.test(value.host)||value.port!==465)throw new Error("Verified TLS SMTP465 required");
  for(const key of ["user","password","from"]){if(typeof value[key]!=="string"||value[key].length<1||value[key].length>(key==="password"?4096:254)||/[\r\n\0]/.test(value[key]))throw new Error("Invalid mail field");}
  if(Buffer.byteLength(value.password,"utf8")>4096)throw new Error("Password byte limit exceeded");
  if(!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(value.from)||typeof value.flowConfirmed!=="boolean")throw new Error("Invalid sender/readiness");
  return {...value};
}
export async function configureMail(root,input){
  const value=validateMailInput(input),directory=path.resolve(root,"deploy","secrets"),stat=await lstat(directory);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("Private secret directory required");
  const actual=await realpath(directory);if((process.platform==="win32"?actual.toLowerCase():actual)!==(process.platform==="win32"?directory.toLowerCase():directory))throw new Error("Redirected secret directory rejected");
  const config=path.join(directory,"mail_config"),password=path.join(directory,"smtp_password");
  for(const file of [config,password]){try{await lstat(file);}catch(error){if(error.code==="ENOENT")continue;throw error;}throw new Error("Mail configuration already exists");}
  let passwordCreated=false,configCreated=false;
  try{
    await writeFile(password,value.password,{flag:"wx",mode:0o444});passwordCreated=true;
    const metadata={host:value.host,port:value.port,user:value.user,from:value.from,flowConfirmed:value.flowConfirmed};
    await writeFile(config,JSON.stringify(metadata)+"\n",{flag:"wx",mode:0o444});configCreated=true;
  }catch(error){if(configCreated)await unlink(config);if(passwordCreated)await unlink(password);throw error;}
  return {configured:true,flowConfirmed:value.flowConfirmed};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.length!==2)throw new Error("Use stdin, not arguments");let bytes=0;const chunks=[];
    for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>8192)throw new Error("Input too large");chunks.push(chunk);}
    const input=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
    await configureMail(path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),JSON.parse(input));console.log("Private SMTP configuration created. No email was sent; readiness does not enable authentication.");
  }catch{console.error("SMTP configuration failed; existing files were not overwritten and secret values are not printed.");process.exitCode=1;}
}
