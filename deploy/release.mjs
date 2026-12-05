import { createHash } from "node:crypto";
import { copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const roots=["apps","packages","deploy","tests","dokumanlar","gelistirme-kayitlari"];
const rootFiles=["package.json","package-lock.json","turbo.json","tsconfig.base.json","eslint.config.mjs","playwright.config.ts","AGENTS.md",".dockerignore",".gitignore",".gitattributes",".env.example"];
const excluded=new Set(["node_modules",".next",".turbo","generated",".git",".codex",".agents",".local-data","secrets","cloudflare","backups","uploads","releases","test-results","playwright-report"]);
const extensions=new Set([".ts",".tsx",".js",".mjs",".cjs",".json",".css",".svg",".png",".jpg",".jpeg",".webp",".ico",".sql",".prisma",".toml",".sh",".yml",".yaml",".md",".woff",".woff2",".ttf"]);
export function releaseFiles(root){
  const found=[];
  function visit(relative){
    const name=path.basename(relative);if(excluded.has(name)||(name.startsWith(".env")&&name!==".env.example"))return;
    const full=path.join(root,relative),stat=lstatSync(full);if(stat.isSymbolicLink())throw new Error("Release refuses symlinks/junctions");
    if(stat.isDirectory()){for(const child of readdirSync(full).sort())visit(path.join(relative,child));}
    else if(stat.isFile()&&(rootFiles.includes(relative)||name===".env.example"||(relative===path.join("deploy","Caddyfile")||relative===path.join("deploy","mail-dns.example.txt")||relative===path.join("deploy","Caddyfile.cloudflare")||relative===path.join("deploy","cem-integrity.service")||relative===path.join("deploy","cem-integrity.timer"))||relative===path.join("apps","web","public",".well-known","security.txt")||relative===path.join("apps","web","public","preview","social-demo.webm")||relative===path.join("apps","web","public","documents","deneme-parti-kvkk.pdf")||extensions.has(path.extname(name)))){if(/[\r\n]/.test(relative))throw new Error("Invalid release path");found.push(relative);}
  }
  for(const name of [...rootFiles,...roots])if(existsSync(path.join(root,name)))visit(name);
  return found.sort();
}
export function createRelease(root){
  const files=releaseFiles(root);if(!files.includes("package-lock.json")||!files.includes(path.join("deploy","compose.yml")))throw new Error("Project source missing");
  const output=path.join(root,"releases");if(existsSync(output)&&lstatSync(output).isSymbolicLink())throw new Error("Invalid release directory");mkdirSync(output,{recursive:true});
  const name=`denemeparti-${new Date().toISOString().replace(/[-:.]/g,"")}.tar.gz`,archive=path.join(output,name);if(existsSync(archive))throw new Error("Release already exists");
  const temporary=mkdtempSync(path.join(os.tmpdir(),"cem-release-")),stage=path.join(temporary,"source");mkdirSync(stage,{mode:0o755});
  try{
    const entries=[];
    for(const relative of files){const source=path.join(root,relative),target=path.join(stage,relative);mkdirSync(path.dirname(target),{recursive:true,mode:0o755});copyFileSync(source,target);const bytes=readFileSync(target);entries.push({path:relative.split(path.sep).join("/"),bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")});}
    writeFileSync(path.join(stage,"release-manifest.json"),JSON.stringify({format:1,createdAt:new Date().toISOString(),files:entries},null,2)+"\n",{mode:0o644});
    const result=spawnSync("tar",["-czf",archive,"-C",stage,"."],{stdio:"pipe",windowsHide:true});if(result.status!==0)throw new Error("Archive creation failed");
    const hash=createHash("sha256").update(readFileSync(archive)).digest("hex");writeFileSync(`${archive}.sha256`,`${hash}  ${name}\n`,{flag:"wx",mode:0o644});
    return {archive,files:entries.length,sha256:hash};
  }finally{
    if(path.dirname(path.resolve(temporary))!==path.resolve(os.tmpdir())||!path.basename(temporary).startsWith("cem-release-"))throw new Error("Refusing unsafe cleanup");
    rmSync(temporary,{recursive:true,force:true});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const result=createRelease(path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."));console.log(`Source release created: ${result.archive}\nFiles: ${result.files}\nSHA-256: ${result.sha256}\nNot deployed; authentication remains closed by default.`);}catch{console.error("Release failed; no secret values are printed.");process.exitCode=1;}
}
