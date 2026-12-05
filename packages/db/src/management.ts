import { AccessDenied, requireAdministratorRole, requireScope, sessionEnabled, tokenDigest } from "@cem/auth";
import { RequestRejected } from "@cem/auth/http";
import { entrySchema,type Entry } from "@cem/core";
import { documentDraftSchema,type DocumentDraft } from "@cem/core/documents";
import { managementListSchema,documentListSchema,managementPageSize,literalManagementSearch } from "@cem/core/management";
import type { Prisma,PrismaClient,Content } from "../generated/client";

const kinds={haber:"NEWS",gundem:"AGENDA",politika:"POLICY",kisi:"PERSON"} as const;
type Page<T>={records:T[];nextCursor:string|null;invalidRecords:number};
export async function requireRead(tx:Prisma.TransactionClient,token:string,scope:string,now:Date){
  const session=await tx.adminSession.findUnique({where:{tokenHash:tokenDigest(token)},include:{account:{include:{grants:true}}}});
  if(!session||!sessionEnabled(session,session.account,now))throw new AccessDenied();
  requireAdministratorRole(session.account);requireScope(session.account.grants,scope,"READ");
}
async function rows(tx:Prisma.TransactionClient,where:Prisma.ContentWhereInput,after?:string){
  let boundary:Prisma.ContentWhereInput|undefined;
  if(after){
    const cursor=await tx.content.findFirst({where:{AND:[where,{id:after}]},select:{id:true,updatedAt:true}});
    if(!cursor)throw new RequestRejected(409);
    boundary={OR:[{updatedAt:{lt:cursor.updatedAt}},{updatedAt:cursor.updatedAt,id:{lt:cursor.id}}]};
  }
  return tx.content.findMany({where:boundary?{AND:[where,boundary]}:where,orderBy:[{updatedAt:"desc"},{id:"desc"}],take:managementPageSize+1});
}
function page<T>(records:Content[],decode:(row:Content)=>T|null):Page<T>{
  const visible=records.slice(0,managementPageSize),decoded=visible.map(decode);
  return {records:decoded.filter((record):record is T=>record!==null),nextCursor:records.length>managementPageSize?visible[visible.length-1].id:null,invalidRecords:decoded.filter(record=>record===null).length};
}
export function createManagementRepository(db:PrismaClient){
  return {
    async contents(sessionToken:string,input:unknown,now=new Date()){
      const value=managementListSchema.parse(input);
      return db.$transaction(async tx=>{
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
        await requireRead(tx,sessionToken,value.scope,now);
        const found=await rows(tx,{scope:value.scope,kind:value.kind?kinds[value.kind]:{in:["NEWS","AGENDA","POLICY","PERSON"]},...(value.q?{title:{contains:literalManagementSearch(value.q),mode:"insensitive"}}:{})},value.after);
        return page<{entry:Entry;version:number}>(found,row=>{
          const parsed=entrySchema.safeParse(row.payload);
          return parsed.success&&Number.isInteger(row.version)&&row.version>0&&row.slug===parsed.data.slug&&row.title===parsed.data.title&&row.kind===kinds[parsed.data.kind]
            ?{entry:parsed.data,version:row.version}:null;
        });
      },{isolationLevel:"RepeatableRead",maxWait:5000,timeout:10000});
    },
    async documents(sessionToken:string,input:unknown,now=new Date()){
      const value=documentListSchema.parse(input);
      return db.$transaction(async tx=>{
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
        await requireRead(tx,sessionToken,"central",now);
        const found=await rows(tx,{scope:"central",kind:"DOCUMENT",status:"DRAFT",...(value.q?{title:{contains:literalManagementSearch(value.q),mode:"insensitive"}}:{})},value.after);
        return page<{document:DocumentDraft;version:number}>(found,row=>{
          const parsed=documentDraftSchema.safeParse(row.payload);
          return parsed.success&&Number.isInteger(row.version)&&row.version>0&&row.slug===parsed.data.slug&&row.title===parsed.data.title
            ?{document:parsed.data,version:row.version}:null;
        });
      },{isolationLevel:"RepeatableRead",maxWait:5000,timeout:10000});
    },
  };
}
