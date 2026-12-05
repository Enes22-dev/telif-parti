import type { PrismaClient,Prisma } from "../generated/client";
import { documentWriteSchema,defaultDocumentCategories } from "@cem/core/documents";
import { siteSettingsSchema } from "@cem/core/cms";
import { authorize,type MutationContext } from "./repository";
import { RequestRejected } from "@cem/auth/http";

export function createDocumentRepository(db:PrismaClient){
  return {async save(context:MutationContext,input:unknown,now=new Date()){
    const {scope,document,expectedVersion}=documentWriteSchema.parse(input);
    return db.$transaction(async tx=>{
      const actor=await authorize(tx,context,scope,"WRITE",now);
      if(document.fileId&&!await tx.documentFile.findFirst({where:{id:document.fileId,scope,state:"PENDING"}}))throw new RequestRejected(400);
      const settings=await tx.siteSettings.findUnique({where:{scope}});
      const categories=settings?siteSettingsSchema.parse(settings.payload).documentCategories:defaultDocumentCategories;
      if(!categories.some(category=>category.id===document.categoryId))throw new RequestRejected(400);
      const data={title:document.title,payload:document as Prisma.InputJsonValue,status:"DRAFT" as const,publishedAt:null};
      let id:string;
      if(expectedVersion===0){const row=await tx.content.create({data:{...data,scope,slug:document.slug,kind:"DOCUMENT"}});id=row.id;}
      else{
        const existing=await tx.content.findUnique({where:{scope_kind_slug:{scope,kind:"DOCUMENT",slug:document.slug}}});
        if(!existing||existing.version!==expectedVersion)throw new RequestRejected(409);
        // This endpoint only edits drafts. It cannot withdraw an already published document.
        if(existing.status!=="DRAFT")throw new RequestRejected(409);
        const changed=await tx.content.updateMany({where:{id:existing.id,scope,kind:"DOCUMENT",status:"DRAFT",version:expectedVersion},data:{...data,version:{increment:1}}});
        if(changed.count!==1)throw new RequestRejected(409);id=existing.id;
      }
      await tx.auditEvent.create({data:{actorId:actor.id,scope,action:"DOCUMENT_DRAFT_SAVED",recordId:id}});
      return {id,version:expectedVersion+1};
    },{isolationLevel:"Serializable"}).catch((error:unknown)=>{
      if(error instanceof Error&&"code" in error&&error.code==="P2002")throw new RequestRejected(409);
      throw error;
    });
  }};
}
