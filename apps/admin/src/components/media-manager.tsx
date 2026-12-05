"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import MediaUpload from "./media-upload";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
import { removedFileReply } from "../lib/file-replies";
type Media={id:string;width:number;height:number;bytes:number;createdAt:Date|string};
export default function MediaManager({scope,records,canWrite}:{scope:string;records:Media[];canWrite:boolean}){
  const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[removed,setRemoved]=useState<string[]>([]);
  const visibleRecords=records.filter(media=>!removed.includes(media.id));
  return <section className="editor-card"><h2>Görseller</h2><p>Kapsam: {scope}. Sayfa başına en fazla 24 dosya listelenir. Kullanılan görseller silinemez.</p><fieldset disabled={!canWrite||busy}><MediaUpload showPicker={false} label="Yeni görsel" scope={scope} onChange={()=>router.refresh()} onBusy={setBusy} onMessage={setMessage}/></fieldset>
    <p role="status">{message}</p>{!visibleRecords.length&&<p>Bu sayfada gösterilecek görsel bulunmuyor.</p>}
    <ul className="media-library">{visibleRecords.map(media=><li key={media.id}><Image unoptimized src={`/api/media/${media.id}`} alt="" width={320} height={200}/><strong>{media.id}</strong><p>{media.width} × {media.height} · {(media.bytes/1024).toFixed(1)} KiB · {new Date(media.createdAt).toLocaleDateString("tr-TR",{timeZone:"Europe/Istanbul"})}</p><button type="button" disabled={!canWrite||busy} onClick={async()=>{
      if(!window.confirm("Görsel kullanılmıyorsa kalıcı olarak silinecek. Devam edilsin mi?"))return;
      setBusy(true);setMessage("");try{
        const result=removedFileReply.parse(await requestAdminJson("/api/media/remove",{scope,id:media.id}));
        setRemoved(previous=>[...previous,media.id]);
        setMessage(result.fileRemoved===true?"Kullanılmayan görsel silindi.":"Kayıt silindi; disk dosyasının temizliği operatör tarafından kontrol edilmeli.");router.refresh();
      }catch(error){setMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Görsel bir kayıtta kullanılıyor. Önce o kayıttan kaldırın.":"Görsel silinemedi. Yetki ve servis durumunu kontrol edin."));}finally{setBusy(false);}
    }}>Kullanılmayan görseli sil</button></li>)}</ul>
  </section>;
}

