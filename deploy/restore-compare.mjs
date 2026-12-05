import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyBackup,inventoryMediaArchive,inventoryDocumentArchive } from "./backup-verify.mjs";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function checkedEntries(value,limit,fileLimit){
  if(!Array.isArray(value)||value.length>limit)throw new Error("Metadata quota rejected");
  const map=new Map();
  for(const entry of value){
    if(!entry||typeof entry!=="object"||Array.isArray(entry)||Object.keys(entry).sort().join(",")!=="bytes,id,sha256"||typeof entry.id!=="string"||!uuid.test(entry.id)||!Number.isInteger(entry.bytes)||entry.bytes<1||entry.bytes>fileLimit||typeof entry.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(entry.sha256))throw new Error("Metadata rejected");
    const id=entry.id.toLowerCase();if(map.has(id))throw new Error("Duplicate metadata");map.set(id,{bytes:entry.bytes,sha256:entry.sha256.toLowerCase()});
  }
  return map;
}
export function compareFileMetadata(metadata,inventories){
  if(!metadata||typeof metadata!=="object"||Array.isArray(metadata)||Object.keys(metadata).sort().join(",")!=="documents,media")throw new Error("Metadata shape rejected");
  for(const [kind,limit,fileLimit] of [["media",164000,50*1024*1024],["documents",1000,16*1024*1024]]){
    const expected=checkedEntries(metadata[kind],limit,fileLimit),actual=checkedEntries(inventories[kind],limit,fileLimit);
    if(expected.size!==actual.size)throw new Error("File count mismatch");
    for(const [id,record] of expected){const file=actual.get(id);if(!file||file.bytes!==record.bytes||file.sha256!==record.sha256)throw new Error("File integrity mismatch");}
  }
  return {matched:true,mediaFiles:metadata.media.length,documentFiles:metadata.documents.length};
}
export async function compareRestoredBackup(root,stem,metadata){
  const verified=await verifyBackup(root,stem);if(verified.format!==2||!verified.documentsIncluded)throw new Error("Format2 required");
  const directory=path.join(root,"deploy","backups"),media=await inventoryMediaArchive(path.join(directory,`${stem}.media.tar`)),documents=await inventoryDocumentArchive(path.join(directory,`${stem}.documents.tar`));
  return compareFileMetadata(metadata,{media:media.entries,documents:documents.entries});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.length!==3)throw new Error("Timestamp required");let size=0;const chunks=[];
    for await(const chunk of process.stdin){size+=chunk.length;if(size>32*1024*1024)throw new Error("Metadata too large");chunks.push(chunk);}
    const metadata=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
    const result=await compareRestoredBackup(path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),process.argv[2],metadata);
    console.log(`Restored metadata matches ${result.mediaFiles} media and ${result.documentFiles} document files. No personal values are printed.`);
  }catch{console.error("Restore file comparison failed; database records and source files were not modified.");process.exitCode=1;}
}
