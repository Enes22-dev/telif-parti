import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat,open,realpath,writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaLimit=50*1024*1024,totalMediaLimit=82*512*1024*1024,maxFiles=82*2000;
const stemPattern=/^\d{8}T\d{6}Z$/;
const imageName=/^(?:\.\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|mp4)$/i;
const pdfName=/^(?:\.\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i;
async function regularFile(file){
  const stat=await lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error("Backup file rejected");
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  const current=await handle.stat();if(!current.isFile()){await handle.close();throw new Error("Backup file rejected");}return handle;
}
function tarText(header,start,length){
  const value=header.subarray(start,start+length);
  // Buffer's ASCII decoder masks the high bit; validate bytes before decoding.
  if(value.some(byte=>byte>127))throw new Error("Non-ASCII tar field rejected");
  const end=value.indexOf(0);return value.subarray(0,end<0?value.length:end).toString("ascii");
}
function tarNumber(header,start,length){const value=tarText(header,start,length).trim();if(!/^[0-7]+$/.test(value))throw new Error("Unsupported tar number");const number=Number.parseInt(value,8);if(!Number.isSafeInteger(number))throw new Error("Tar number exceeds safe bounds");return number;}

// Only the application's UUID WebP files are valid here. No links, paths or PAX records.
async function inspectArchive(file,policy,includeEntries=false){
  const handle=await regularFile(file);
  try{
    const stat=await handle.stat();if(stat.size<1024||stat.size%512!==0||stat.size>policy.archiveLimit)throw new Error("Archive size rejected");
    let offset=0,zeroBlocks=0,files=0,bytes=0;const names=new Set(),entries=[];
    const header=Buffer.alloc(512);
    while(offset<stat.size){
      const read=await handle.read(header,0,512,offset);if(read.bytesRead!==512)throw new Error("Truncated media archive");offset+=512;
      if(header.every(value=>value===0)){zeroBlocks++;if(zeroBlocks>40)throw new Error("Excess tar padding");continue;}
      if(zeroBlocks)throw new Error("Data after tar end marker");
      const checksum=tarNumber(header,148,8);let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:header[i];if(sum!==checksum)throw new Error("Tar checksum rejected");
      if(!header.subarray(257,263).equals(Buffer.from("ustar\0"))||!header.subarray(263,265).equals(Buffer.from("00")))throw new Error("Unsupported tar format");
      const name=tarText(header,0,100),prefix=tarText(header,345,155),link=tarText(header,157,100),type=header[156],size=tarNumber(header,124,12);
      if(prefix||link)throw new Error("Archive paths and links rejected");
      if(type===53){if(name!=="./"&&name!==".")throw new Error("Unexpected archive directory");if(size!==0)throw new Error("Directory payload rejected");continue;}
      if(type!==0&&type!==48)throw new Error("Unsupported archive entry");
      if(!policy.name.test(name)||size<1||size>policy.fileLimit)throw new Error("Archive entry rejected");
      const identity=name.replace(/^\.\//,"").toLowerCase(),recordId=identity.replace(/\.(webp|mp4|pdf)$/, "");if(names.has(recordId))throw new Error("Duplicate media entry");names.add(recordId);
      files++;bytes+=size;if(files>policy.maxFiles||bytes>policy.totalLimit)throw new Error("Archive quota exceeded");
      if(includeEntries){
        const hash=createHash("sha256"),chunk=Buffer.alloc(65536);let remaining=size,position=offset;
        while(remaining){const wanted=Math.min(remaining,chunk.length),read=await handle.read(chunk,0,wanted,position);if(read.bytesRead!==wanted)throw new Error("Truncated file payload");hash.update(chunk.subarray(0,wanted));position+=wanted;remaining-=wanted;}
        entries.push({id:recordId,bytes:size,sha256:hash.digest("hex")});
      }
      offset+=Math.ceil(size/512)*512;if(offset>stat.size)throw new Error("Truncated media payload");
    }
    if(zeroBlocks<2)throw new Error("Missing tar end marker");return {files,bytes,...(includeEntries?{entries}:{})};
  }finally{await handle.close();}
}
export const inspectMediaArchive=file=>inspectArchive(file,{name:imageName,fileLimit:mediaLimit,maxFiles,totalLimit:totalMediaLimit,archiveLimit:44*1024*1024*1024});
export const inspectDocumentArchive=file=>inspectArchive(file,{name:pdfName,fileLimit:16*1024*1024,maxFiles:1000,totalLimit:256*1024*1024,archiveLimit:270*1024*1024});
export const inventoryMediaArchive=file=>inspectArchive(file,{name:imageName,fileLimit:mediaLimit,maxFiles,totalLimit:totalMediaLimit,archiveLimit:44*1024*1024*1024},true);
export const inventoryDocumentArchive=file=>inspectArchive(file,{name:pdfName,fileLimit:16*1024*1024,maxFiles:1000,totalLimit:256*1024*1024,archiveLimit:270*1024*1024},true);
async function digest(file,requireDump=false){
  const handle=await regularFile(file);
  try{
    const stat=await handle.stat();
    if(requireDump){const signature=Buffer.alloc(5);if((await handle.read(signature,0,5,0)).bytesRead!==5||!signature.equals(Buffer.from("PGDMP")))throw new Error("Expected PostgreSQL custom dump");}
    const hash=createHash("sha256");let bytes=0;
    for await(const chunk of handle.createReadStream({start:0,autoClose:false})){bytes+=chunk.length;hash.update(chunk);}
    if(bytes!==stat.size)throw new Error("Backup changed while reading");return {bytes,sha256:hash.digest("hex")};
  }finally{await handle.close();}
}
async function backupPaths(root,stem){
  if(!stemPattern.test(stem))throw new Error("Invalid backup timestamp");
  const directory=path.resolve(root,"deploy","backups"),stat=await lstat(directory);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("Backup directory rejected");
  const canonical=await realpath(directory);if((process.platform==="win32"?canonical.toLowerCase():canonical)!==(process.platform==="win32"?directory.toLowerCase():directory))throw new Error("Redirected backup directory rejected");
  return {directory,dump:path.join(directory,`${stem}.dump`),media:path.join(directory,`${stem}.media.tar`),documents:path.join(directory,`${stem}.documents.tar`),manifest:path.join(directory,`${stem}.manifest.json`)};
}
export async function createBackupManifest(root,stem){
  const files=await backupPaths(root,stem),media=await inspectMediaArchive(files.media),documents=await inspectDocumentArchive(files.documents);
  const dumpHash=await digest(files.dump,true),mediaHash=await digest(files.media),documentsHash=await digest(files.documents);
  const manifest={format:2,createdAt:new Date().toISOString(),stem,dump:dumpHash,media:mediaHash,documents:documentsHash,mediaEntries:media,documentsEntries:documents};
  await writeFile(files.manifest,JSON.stringify(manifest,null,2)+"\n",{flag:"wx",mode:0o600});return manifest;
}
export async function verifyBackup(root,stem){
  const files=await backupPaths(root,stem),handle=await regularFile(files.manifest);let manifest;
  try{if((await handle.stat()).size>4096)throw new Error("Manifest size rejected");manifest=JSON.parse(await handle.readFile("utf8"));}finally{await handle.close();}
  if(!manifest||![1,2].includes(manifest.format)||manifest.stem!==stem||!/^\d{4}-\d{2}-\d{2}T/.test(manifest.createdAt??""))throw new Error("Backup manifest rejected");
  const keys=manifest.format===2?["dump","media","documents"]:["dump","media"];
  for(const key of keys){const value=manifest[key];if(!value||!Number.isSafeInteger(value.bytes)||value.bytes<1||!/^[a-f0-9]{64}$/.test(value.sha256))throw new Error("Backup digest rejected");}
  const media=await inspectMediaArchive(files.media),dumpHash=await digest(files.dump,true),mediaHash=await digest(files.media);
  for(const [key,value] of [["dump",dumpHash],["media",mediaHash]])if(value.bytes!==manifest[key].bytes||value.sha256!==manifest[key].sha256)throw new Error("Backup integrity mismatch");
  if(media.files!==manifest.mediaEntries?.files||media.bytes!==manifest.mediaEntries?.bytes)throw new Error("Media inventory mismatch");
  if(manifest.format===2){const documents=await inspectDocumentArchive(files.documents),documentsHash=await digest(files.documents);if(documentsHash.bytes!==manifest.documents.bytes||documentsHash.sha256!==manifest.documents.sha256||documents.files!==manifest.documentsEntries?.files||documents.bytes!==manifest.documentsEntries?.bytes)throw new Error("Document backup integrity mismatch");}
  return {verified:true,format:manifest.format,mediaFiles:media.files,mediaBytes:media.bytes,documentsIncluded:manifest.format===2};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,stem,...extra]=process.argv.slice(2),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
  try{
    if(extra.length||!stem||!["create","verify"].includes(mode))throw new Error("Invalid command");
    if(mode==="create")await createBackupManifest(root,stem);else {const result=await verifyBackup(root,stem);if(!result.documentsIncluded)console.log("Legacy format-1 backup: PDF files are not included.");}
    console.log("Backup files and media archive checks passed. This is not a database restore test or an authenticity signature.");
  }catch{console.error("Backup verification failed. Keep the source files and investigate; nothing was restored or deleted.");process.exitCode=1;}
}
