"use client";
import PanelIcon from "./panel-icon";
import { useId } from "react";
import { z } from "zod";
import MediaPicker from "./media-picker";
import { requestAdminUpload,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
import { uploadedMediaReply } from "../lib/file-replies";
export default function MediaUpload({scope,value,onChange,onBusy,onMessage,label="Anasayfa ana görseli",showPicker=true}:{scope:string;value?:string|null;onChange:(id:string|null)=>void;onBusy:(value:boolean)=>void;onMessage:(message:string)=>void;label?:string;showPicker?:boolean}){
  const id=useId();
  return <div><label htmlFor={id}><PanelIcon name="edit"/>{label} (JPEG, PNG veya WebP; en fazla 10 MiB kaynak; 2 MiB WebP çıktı)</label><input id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={async event=>{
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    if(file.size<1||file.size>10*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)){onMessage("Boş olmayan, desteklenen bir görsel seçin; boyut 10 MiB kaynak; 2 MiB WebP çıktı’ı aşmamalı.");return;}
    onBusy(true);onMessage("");try{
      const parsed=uploadedMediaReply.parse(await requestAdminUpload("/api/media",scope,file));
      onChange(parsed.id);onMessage("Görsel yüklendi. Yayımlamak için kaydı tamamlayın.");
    }catch(error){onMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===429?"Yükleme sınırına ulaşıldı. Daha sonra tekrar deneyin.":"Görsel yüklenemedi. Yetki ve depolama durumunu kontrol edin."));}finally{onBusy(false);}
  }}/>{showPicker&&<MediaPicker key={scope} scope={scope} onChange={id=>{onChange(id);onMessage("Mevcut görsel seçildi. Kaydı tamamlayın.");}}/>}{value&&<p>Görsel seçildi. <button type="button" onClick={()=>onChange(null)}><PanelIcon name="trash"/>Görseli kaldır</button></p>}</div>;
}
