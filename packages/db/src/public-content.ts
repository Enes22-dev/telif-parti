import {RequestRejected} from '@cem/auth/http';
import {entrySchema,normalizeSearch,type Entry} from '@cem/core';
import {publicListSchema,publicLookupSchema,publicPageSize,publicPageSchema} from '@cem/core/public-content';
import {literalManagementSearch} from '@cem/core/management';
import type {Content,Prisma,PrismaClient} from '../generated/client';
const kinds={haber:'NEWS',gundem:'AGENDA',politika:'POLICY',kisi:'PERSON'} as const;
function decode(row:Content,now:Date,scope:string,kind?:Entry['kind'],slug?:string):Entry|null{
 const parsed=entrySchema.safeParse(row.payload);
 return parsed.success&&parsed.data.published&&row.status==='PUBLISHED'&&row.scope===scope&&(!kind||parsed.data.kind===kind)&&(!slug||parsed.data.slug===slug)&&row.slug===parsed.data.slug&&row.title===parsed.data.title&&row.kind===kinds[parsed.data.kind]&&row.publishedAt instanceof Date&&row.publishedAt.getTime()===Date.parse(parsed.data.publishedAt)&&row.publishedAt<=now?parsed.data:null;
}
async function available(tx:Prisma.TransactionClient,scope:string){
 if(scope==='central')return true;const province=await tx.province.findUnique({where:{code:scope.slice(3)},select:{active:true,siteReady:true}});return province?.active===true&&province.siteReady===true;
}
export function createPublicContentRepository(db:PrismaClient){return {
 async list(input:unknown,now=new Date()){
  const value=publicListSchema.parse(input);
  return db.$transaction(async tx=>{
   await tx.$executeRaw`SET TRANSACTION READ ONLY`;await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
   if(!await available(tx,value.scope))return {entries:[],nextCursor:null};
   const terms=normalizeSearch(value.q).split(/\s+/).filter(Boolean).map(literalManagementSearch);
   const where:Prisma.ContentWhereInput={scope:value.scope,status:'PUBLISHED',publishedAt:{lte:now},kind:value.kind?kinds[value.kind]:{in:['NEWS','AGENDA','POLICY','PERSON']},...(terms.length?{AND:terms.map(term=>({searchText:{contains:term}}))}:{})};
   let boundary:Prisma.ContentWhereInput|undefined;
   if(value.after){const cursor=await tx.content.findFirst({where:{AND:[where,{id:value.after}]},select:{id:true,publishedAt:true}});if(!cursor?.publishedAt)throw new RequestRejected(409);boundary={OR:[{publishedAt:{lt:cursor.publishedAt}},{publishedAt:cursor.publishedAt,id:{lt:cursor.id}}]};}
   const rows=await tx.content.findMany({where:boundary?{AND:[where,boundary]}:where,orderBy:[{publishedAt:'desc'},{id:'desc'}],take:publicPageSize+1});
   const visible=rows.slice(0,publicPageSize),entries=visible.flatMap(row=>{const entry=decode(row,now,value.scope,value.kind);return entry?[entry]:[];});
   return publicPageSchema.parse({entries,nextCursor:rows.length>publicPageSize?visible.at(-1)!.id:null});
  },{isolationLevel:'RepeatableRead',maxWait:5000,timeout:10000});
 },
 async detail(input:unknown,now=new Date()){
  const value=publicLookupSchema.parse(input);
  return db.$transaction(async tx=>{
   await tx.$executeRaw`SET TRANSACTION READ ONLY`;await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
   if(!await available(tx,value.scope))return null;
   const row=await tx.content.findFirst({where:{scope:value.scope,kind:kinds[value.kind],slug:value.slug,status:'PUBLISHED',publishedAt:{lte:now}}});
   return row?decode(row,now,value.scope,value.kind,value.slug):null;
  },{isolationLevel:'RepeatableRead',maxWait:5000,timeout:10000});
 }
};}
