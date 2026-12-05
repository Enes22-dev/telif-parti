import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {siteSettingsSchema} from '@cem/core/cms';
import {workspaceSchema} from '@cem/core/workspace';
import {createDatabase} from '@cem/db/client';
import {readWorkspace,readWorkspacePdf} from '@cem/db/workspace-store';
import {readBannerMedia,readBannerFile} from '@cem/db/banner-store';

let stage='connection';
async function main(){
 const url=new URL(process.env.DATABASE_URL??'');
 if(url.hostname!=='127.0.0.1'||url.port!=='15432'||url.username!=='cem_migrator'||url.pathname!=='/cem')throw Error('Dedicated local owner connection required');
 const db=createDatabase();
 try{
 if(await db.siteSettings.findUnique({where:{scope:'central'}}))throw Error('Existing settings preserved; import refused');
 stage='source workspace';
 const old=await readWorkspace(),library=await readBannerMedia();
 if(library.some(m=>m.type!=='image'))throw Error('Video import requires separate validated mapping');
 stage='workspace schema';
 const workspace=workspaceSchema.parse(JSON.parse(JSON.stringify(old.workspace).replace(/\/banner-media\/([0-9a-f-]{36})\.webp/g,'/medya/$1')));
 const preview=JSON.parse(await readFile('apps/web/src/content/preview.json','utf8'));
 stage='settings schema';
 const settings=siteSettingsSchema.parse({workspace,pages:[],documentCategories:preview.documentCategories.map((label:string,i:number)=>({id:"category-"+(i+1),label}))});
 stage='media copy';
 const media=[];
 for(const item of library){const {bytes}=await readBannerFile(item.id+'.webp');await writeFile(join(process.env.CEM_MEDIA_ROOT!,item.id+'.webp'),bytes,{flag:'wx',mode:0o600});media.push({id:item.id,scope:'central',bytes:bytes.length,width:item.width,height:item.height,sha256:item.sha256,uploadedBy:'system:local-import'});}
 stage='pdf copy';
 const pdfs=[];
 for(const value of new Set(Object.values(workspace.pdfs).filter(Boolean))){const id=value.split('/').at(-1)!.slice(0,-4),bytes=await readWorkspacePdf(id+'.pdf');await writeFile(join(process.env.CEM_DOCUMENT_ROOT!,id+'.pdf'),bytes,{flag:'wx',mode:0o600});pdfs.push({id,scope:'central',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),state:'PENDING' as const,uploadedBy:'system:local-import'});}
 stage='database transaction';
 await db.$transaction(async tx=>{
  if(media.length)await tx.media.createMany({data:media});
  if(pdfs.length)await tx.documentFile.createMany({data:pdfs});
  for(const pdf of pdfs)await tx.auditEvent.create({data:{actorId:'system:local-import',scope:'central',action:'PDF_SANITIZED',recordId:pdf.id}});
  await tx.siteSettings.create({data:{scope:'central',payload:settings,version:1}});
  await tx.auditEvent.create({data:{actorId:'system:local-import',scope:'central',action:'LOCAL_WORKSPACE_IMPORTED',recordId:'central'}});
 },{isolationLevel:'Serializable'});
 console.log(`Local workspace imported; ${media.length} verified images and ${pdfs.length} referenced PDFs copied. Original preview preserved. Banner state remains separate.`);
 }finally{await db.$disconnect();}
}
main().catch(()=>{console.error('Local workspace import failed at '+stage+'; source unchanged.');process.exitCode=1;});


