import {siteSettingsSchema} from "@cem/core/cms";
import { randomUUID,createHash } from "node:crypto";
import { writeFile,unlink,lstat,open } from "node:fs/promises";
import { constants } from "node:fs";
import type { PrismaClient } from "../generated/client";
import { documentFileLimit,documentFileRejectSchema } from "@cem/core/documents";
import { authorize,type MutationContext } from "./repository";
import { mediaPath } from "./media";
import { RequestRejected } from "@cem/auth/http";
import { AccessDenied,settingsEditorMode } from "@cem/auth";
import { z } from "zod";

// This is only an intake signature check, not PDF parsing or malware validation.
export function pdfIntakeValid(bytes:Buffer,mime:string){
  return mime==="application/pdf"&&bytes.length>=16&&bytes.length<=documentFileLimit&&/^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)/.test(bytes.subarray(0,16).toString("latin1"))&&/%%EOF[\x09\x0a\x0d\x20]*$/.test(bytes.subarray(-1024).toString("latin1"));
}
export async function documentFilePath(root:string,id:string){
  // Reuse UUID + regular canonical directory checks; PDFs use a separate root/extension.
  const checked=await mediaPath(root,id);return checked.slice(0,-5)+".pdf";
}
export function createDocumentFileRepository(db:PrismaClient,root:string){
  return {async review(context:MutationContext,input:unknown){
    const {id}=documentFileRejectSchema.parse(input);
    return db.$transaction(async tx=>{
      await authorize(tx,context,"central","READ",new Date());
      const actor=await authorize(tx,context,"central","PUBLISH",new Date());
      const file=await tx.documentFile.findFirst({where:{id,scope:"central"}});
      if(!file)throw new RequestRejected(404);
      if(file.state!=="PENDING")throw new RequestRejected(409);
      const path=await documentFilePath(root,id),stat=await lstat(path);
      if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==file.bytes||file.bytes<16||file.bytes>documentFileLimit)throw new RequestRejected(503);
      const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
      let bytes:Buffer;
      try{
        const current=await handle.stat();
        if(!current.isFile()||current.size!==file.bytes||current.ino!==stat.ino||current.dev!==stat.dev)throw new RequestRejected(503);
        bytes=Buffer.alloc(file.bytes);let offset=0;
        while(offset<bytes.length){const part=await handle.read(bytes,offset,bytes.length-offset,offset);if(!part.bytesRead)throw new RequestRejected(503);offset+=part.bytesRead;}
        const extra=Buffer.alloc(1);if((await handle.read(extra,0,1,offset)).bytesRead||createHash("sha256").update(bytes).digest("hex")!==file.sha256)throw new RequestRejected(503);
      }finally{await handle.close();}
      await tx.auditEvent.create({data:{actorId:actor.id,scope:"central",action:"DOCUMENT_FILE_REVIEW_DOWNLOADED",recordId:id}});
      return bytes;
    },{isolationLevel:"Serializable"});
  },async upload(context:MutationContext,bytes:Buffer,mime:string){
    // Settings editors (management admin or moderator portal) may upload Parti PDFs.
    await db.$transaction(async tx=>{const actor=await authorize(tx,context,"central","WRITE",new Date(),true);if(!settingsEditorMode(actor))throw new AccessDenied();},{isolationLevel:"Serializable"});
    if(!pdfIntakeValid(bytes,mime))throw new RequestRejected(400);
    const id=randomUUID(),path=await documentFilePath(root,id),sha256=createHash("sha256").update(bytes).digest("hex");
    await writeFile(path,bytes,{flag:"wx",mode:0o600});
    try{return await db.$transaction(async tx=>{
      const actor=await authorize(tx,context,"central","WRITE",new Date(),true);if(!settingsEditorMode(actor))throw new AccessDenied();
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"central:documents"}, 30))`;
      const usage=await tx.documentFile.aggregate({where:{scope:"central"},_sum:{bytes:true},_count:{_all:true}});
      if((usage._sum.bytes??0)+bytes.length>256*1024*1024||usage._count._all>=1000)throw new RequestRejected(507);
      await tx.documentFile.create({data:{id,scope:"central",bytes:bytes.length,sha256,state:"PENDING",uploadedBy:actor.id}});
      await tx.auditEvent.create({data:{actorId:actor.id,scope:"central",action:"DOCUMENT_FILE_QUARANTINED",recordId:id}});
      return {id,state:"PENDING" as const};
    },{isolationLevel:"Serializable"});}catch(error){await unlink(path);throw error;}
  },async reject(context:MutationContext,input:unknown){
    const {id}=documentFileRejectSchema.parse(input);
    return db.$transaction(async tx=>{
      await authorize(tx,context,"central","WRITE",new Date());
      const actor=await authorize(tx,context,"central","PUBLISH",new Date());
      const file=await tx.documentFile.findFirst({where:{id,scope:"central"},select:{id:true,state:true}});
      if(!file)throw new RequestRejected(404);
      if(file.state!=="PENDING")throw new RequestRejected(409);
      const settings=siteSettingsSchema.safeParse((await tx.siteSettings.findUnique({where:{scope:"central"}}))?.payload);if(settings.success&&settings.data.workspace&&[...Object.values(settings.data.workspace.pdfs),...settings.data.workspace.documents.map(d=>d.url)].includes(`/workspace-files/${id}.pdf`))throw new RequestRejected(409);
    const changed=await tx.documentFile.updateMany({where:{id,scope:"central",state:"PENDING"},data:{state:"REJECTED"}});
      if(changed.count!==1)throw new RequestRejected(409);
      await tx.auditEvent.create({data:{actorId:actor.id,scope:"central",action:"DOCUMENT_FILE_REJECTED",recordId:id}});
      return {id,state:"REJECTED" as const};
    },{isolationLevel:"Serializable"});
  },async remove(context:MutationContext,id:string){
    z.string().uuid().parse(id);const path=await documentFilePath(root,id);
    await db.$transaction(async tx=>{
      const actor=await authorize(tx,context,"central","WRITE",new Date());
      const file=await tx.documentFile.findFirst({where:{id,scope:"central"}});if(!file)throw new RequestRejected(404);
      if(await tx.content.findFirst({where:{scope:"central",kind:"DOCUMENT",payload:{path:["fileId"],equals:id}},select:{id:true}}))throw new RequestRejected(409);
      const settings=siteSettingsSchema.safeParse((await tx.siteSettings.findUnique({where:{scope:"central"}}))?.payload);if(settings.success&&settings.data.workspace&&[...Object.values(settings.data.workspace.pdfs),...settings.data.workspace.documents.map(d=>d.url)].includes(`/workspace-files/${id}.pdf`))throw new RequestRejected(409);
      const changed=await tx.documentFile.deleteMany({where:{id,scope:"central"}});if(changed.count!==1)throw new RequestRejected(409);
      await tx.auditEvent.create({data:{actorId:actor.id,scope:"central",action:"DOCUMENT_FILE_RECORD_DELETED",recordId:id}});
    },{isolationLevel:"Serializable"});
    try{await unlink(path);return {deleted:true,fileRemoved:true};}catch{return {deleted:true,fileRemoved:false};}
  }};
}
