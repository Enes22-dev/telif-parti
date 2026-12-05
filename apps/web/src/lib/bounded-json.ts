export async function boundedJson(response:Response,maxBytes=8*1024*1024):Promise<unknown>{
  if(!Number.isInteger(maxBytes)||maxBytes<1||maxBytes>8*1024*1024)throw new Error("Invalid payload policy");
  if(!response.ok||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get("content-type")??"")||!response.body)throw new Error("Invalid content response");
  const length=response.headers.get("content-length");if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))throw new Error("Content exceeds limit");
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{
    while(true){const value=await reader.read();if(value.done)break;size+=value.value.byteLength;if(size>maxBytes)throw new Error("Content exceeds limit");chunks.push(value.value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}
