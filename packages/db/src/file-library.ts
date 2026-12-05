import { RequestRejected } from "@cem/auth/http";
import { fileLibraryPageSize,fileLibraryQuerySchema,documentLibraryQuerySchema,mediaLibraryPageSchema,documentLibraryPageSchema } from "@cem/core/file-library";
import type { PrismaClient,Prisma } from "../generated/client";
import { requireRead } from "./management";

export function createFileLibraryRepository(db:PrismaClient){
  return {
    async media(token:string,input:unknown,now=new Date()){
      const value=fileLibraryQuerySchema.parse(input);
      return db.$transaction(async tx=>{
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
        await requireRead(tx,token,value.scope,now);
        let boundary:Prisma.MediaWhereInput|undefined;
        if(value.after){const row=await tx.media.findFirst({where:{id:value.after,scope:value.scope},select:{id:true,createdAt:true}});if(!row)throw new RequestRejected(409);boundary={OR:[{createdAt:{lt:row.createdAt}},{createdAt:row.createdAt,id:{lt:row.id}}]};}
        const rows=await tx.media.findMany({where:{scope:value.scope,...(boundary?{AND:[boundary]}:{})},select:{id:true,kind:true,duration:true,width:true,height:true,bytes:true,createdAt:true,title:true,gallery:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:fileLibraryPageSize+1});
        const records=rows.slice(0,fileLibraryPageSize).map(row=>({...row,createdAt:row.createdAt.toISOString()}));
        return mediaLibraryPageSchema.parse({records,nextCursor:rows.length>fileLibraryPageSize?records.at(-1)!.id:null});
      },{isolationLevel:"RepeatableRead",maxWait:5000,timeout:10000});
    },
    async documents(token:string,input:unknown={},now=new Date()){
      const value=documentLibraryQuerySchema.parse(input);
      return db.$transaction(async tx=>{
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
        await requireRead(tx,token,"central",now);
        let boundary:Prisma.DocumentFileWhereInput|undefined;
        if(value.after){const row=await tx.documentFile.findFirst({where:{id:value.after,scope:"central"},select:{id:true,createdAt:true}});if(!row)throw new RequestRejected(409);boundary={OR:[{createdAt:{lt:row.createdAt}},{createdAt:row.createdAt,id:{lt:row.id}}]};}
        const rows=await tx.documentFile.findMany({where:{scope:"central",...(boundary?{AND:[boundary]}:{})},select:{id:true,bytes:true,state:true,createdAt:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:fileLibraryPageSize+1});
        const records=rows.slice(0,fileLibraryPageSize).map(row=>({...row,createdAt:row.createdAt.toISOString()}));
        return documentLibraryPageSchema.parse({records,nextCursor:rows.length>fileLibraryPageSize?records.at(-1)!.id:null});
      },{isolationLevel:"RepeatableRead",maxWait:5000,timeout:10000});
    }
  };
}
