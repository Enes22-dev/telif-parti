"use client";
import { useState,useId } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { districtCreateSchema,districtSlug } from "@cem/core/organisation";
import { requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
const savedSchema=z.object({id:z.string().uuid(),provinceVersion:z.number().int().positive()}).strict();
export default function DistrictCreator({provinceCode,provinceVersion,disabled,onBusy,onCreated,onDirty}:{provinceCode:string;provinceVersion:number;disabled:boolean;onBusy:(value:boolean)=>void;onCreated:(version:number)=>void;onDirty?:(value:boolean)=>void}){
  const id=useId(),router=useRouter(),[name,setName]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),slug=districtSlug(name);
  return <details className="district-creator"><summary>Yeni ilçe kaydı ekle</summary><p>İlçe adını doğrulanmış kaynağa göre girin. Kayıt pasif ve boş başkanlık bilgisiyle oluşturulur. Ardından başkanlığı üstteki listeden seçip bilgilerini düzenleyin.</p>
    <form onSubmit={async event=>{
      event.preventDefault();if(disabled||busy)return;const parsed=districtCreateSchema.safeParse({provinceCode,name,slug,expectedProvinceVersion:provinceVersion});if(!parsed.success){setMessage("İlçe adını ve oluşturulan kısa adı kontrol edin.");return;}
      setBusy(true);onBusy(true);setMessage("");try{
        const saved=savedSchema.parse(await requestAdminJson("/api/cms/district",parsed.data));
        if(saved.provinceVersion!==provinceVersion+1)throw new AdminRequestError("response");onCreated(saved.provinceVersion);setName("");onDirty?.(false);setMessage("İlçe pasif olarak oluşturuldu. Güncellenen başkanlık listesinden seçebilirsiniz.");router.refresh();
      }catch(error){setMessage(error instanceof z.ZodError?"Beklenmeyen yanıt.":adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"İl kaydı değişti, ilçe zaten var veya ilçe sınırına ulaşıldı. Güncel listeyi kontrol edin.":"İlçe kaydı oluşturulamadı. Yetki ve servis durumunu kontrol edin."));}finally{setBusy(false);onBusy(false);}
    }}><fieldset disabled={disabled||busy}><label htmlFor={id}>İlçenin adı</label><input id={id} value={name} maxLength={100} required onChange={event=>{setName(event.target.value);onDirty?.(event.target.value.length>0);}}/><p>Bağlantı kısa adı: {slug||"Henüz belirlenmedi"}</p><button disabled={disabled||busy}>{busy?"Oluşturuluyor…":"Pasif ilçe kaydı oluştur"}</button></fieldset><p role="status" aria-live="polite">{message}</p></form>
  </details>;
}
