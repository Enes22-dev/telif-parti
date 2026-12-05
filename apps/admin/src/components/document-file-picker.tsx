"use client";
import PanelIcon from "./panel-icon";
import { useState,useId,useEffect,useRef } from "react";
import { z } from "zod";
import { documentFileLimit,documentFilesSchema,documentFileRejectedReplySchema } from "@cem/core/documents";
import { documentLibraryPageSchema } from "@cem/core/file-library";
import { requestAdminUpload,requestDocumentReview,requestAdminLibrary,requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
import { removedFileReply } from "../lib/file-replies";
const uploadedSchema=z.object({id:z.string().uuid(),state:z.literal("PENDING")}).strict();
export default function DocumentFilePicker({value,onChange,onBusy,onMessage,canReview=false,canWrite=true}:{value?:string|null;onChange:(id:string|null)=>void;onBusy:(value:boolean)=>void;onMessage:(value:string)=>void;canReview?:boolean;canWrite?:boolean}){
  const id=useId(),[records,setRecords]=useState<z.infer<typeof documentFilesSchema>>([]),[open,setOpen]=useState(false);
  const [nextCursor,setNextCursor]=useState<string|null>(null),[history,setHistory]=useState<(string|undefined)[]>([undefined]);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{const current=controller.current;controller.current=null;current?.abort();},[]);
  async function load(nextHistory:(string|undefined)[]){
    const taskController=new AbortController();controller.current?.abort();controller.current=taskController;
    onBusy(true);onMessage("");try{
      const page=documentLibraryPageSchema.parse(await requestAdminLibrary("/api/document-files/library",undefined,{after:nextHistory.at(-1),signal:taskController.signal}));
      if(taskController.signal.aborted)return false;
      setRecords(page.records);setNextCursor(page.nextCursor);setHistory(nextHistory);setOpen(true);
      return true;
    }catch(error){if(!taskController.signal.aborted)onMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Sayfanın başlangıç kaydı değişti. İlk sayfadan yeniden başlayın.":"Belge dosyaları alınamadı."));return false;}finally{if(controller.current===taskController){controller.current=null;onBusy(false);}}
  }
  return <div><label htmlFor={id}><PanelIcon name="edit"/>PDF dosyası (en fazla 16 MiB)</label><input id={id} type="file" disabled={!canWrite} accept="application/pdf" onChange={async event=>{
    const file=event.target.files?.[0];event.target.value="";if(!file||!canWrite)return;
    if(file.size<1||file.size>documentFileLimit||file.type!=="application/pdf"){onMessage("Boş olmayan bir PDF seçin; dosya 16 MiB sınırını aşmamalı.");return;}
    onBusy(true);onMessage("");try{
      const result=uploadedSchema.parse(await requestAdminUpload("/api/document-files","central",file));onChange(result.id);onMessage("Dosya inceleme kuyruğuna alındı. Taslağa bağlamak için kaydedin; henüz yayımlanamaz. İnceleme yetkisi olan yönetici özel indirme yapabilir.");
    }catch(error){onMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===429?"Yükleme sınırına ulaşıldı. Daha sonra tekrar deneyin.":"PDF yüklenemedi. Yetki, format ve depolama durumunu kontrol edin."));}finally{onBusy(false);}
  }}/><button type="button" onClick={async()=>{
    if(open){setOpen(false);return;}await load([undefined]);
  }}><PanelIcon name="edit"/>{open?"Dosya listesini kapat":"Yüklenen PDF dosyalarından seç"}</button>
    {value&&<p>Dosya taslağa seçildi. <button type="button" disabled={!canWrite} onClick={()=>onChange(null)}><PanelIcon name="trash"/>Dosyayı taslaktan kaldır</button></p>}
    {open&&<ul><PanelIcon name="edit"/>{records.map(file=><li key={file.id}><p>{file.id} · {(file.bytes/1024).toFixed(1)} KiB · {file.state==="PENDING"?"İnceleme bekliyor":"Reddedilmiş"}</p><button type="button" disabled={!canWrite||file.state!=="PENDING"} onClick={()=>{onChange(file.id);setOpen(false);onMessage("Dosya seçildi; taslağı kaydedin.");}}><PanelIcon name="edit"/>Taslağa seç</button><button type="button" disabled={!canWrite} onClick={async()=>{
      if(!window.confirm("Dosya bir taslakta kullanılmıyorsa kalıcı olarak silinecek. Devam edilsin mi?"))return;
      onBusy(true);onMessage("");try{
        const result=removedFileReply.parse(await requestAdminJson("/api/document-files/remove",{id:file.id}));
        setRecords(current=>current.filter(record=>record.id!==file.id));if(value===file.id)onChange(null);
        const refreshed=await load(history);
        const resultMessage=result.fileRemoved===true?"Kullanılmayan dosya silindi.":"Kayıt silindi; disk temizliği operatör tarafından kontrol edilmeli.";
        onMessage(refreshed?resultMessage:`${resultMessage} Liste yenilenemedi. İlk sayfadan tekrar deneyin.`);
      }catch(error){onMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Dosya bir taslakta kullanılıyor. Önce o kayıttan kaldırıp kaydedin.":"Dosya silinemedi."));}finally{onBusy(false);}
    }}><PanelIcon name="trash"/>Kullanılmayan dosyayı sil</button>{canReview&&file.state==="PENDING"&&<button type="button" onClick={async()=>{
      if(!window.confirm("Bu PDF henüz güvenlik incelemesinden geçmedi. Yalnız izole inceleme ortamına indirin; panel dosyayı açmaz ve güvenli olduğunu onaylamaz. Devam edilsin mi?"))return;
      onBusy(true);onMessage("");try{
        const blob=await requestDocumentReview(file.id),url=URL.createObjectURL(blob),link=document.createElement("a");
        link.href=url;link.download=`review-${file.id}.pdf`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        onMessage("İnceleme dosyası indirildi. Dosya karantinada; indirme onay veya yayın değildir.");
      }catch(error){onMessage(adminRequestMessage(error,"İnceleme dosyası indirilemedi. Yetki, dosya durumu ve bütünlüğünü kontrol edin."));}finally{onBusy(false);}
    }}><PanelIcon name="edit"/>İnceleme için indir</button>}{canReview&&canWrite&&file.state==="PENDING"&&<button type="button" onClick={async()=>{
      if(!window.confirm("Dosya reddedilecek. Mevcut taslaklar değişmez; bu dosya yeniden seçilemez ve yayımlanmaz. Devam edilsin mi?"))return;
      onBusy(true);onMessage("");try{
        const result=documentFileRejectedReplySchema.parse(await requestAdminJson("/api/document-files/reject",{id:file.id}));
        if(result.id!==file.id)throw new AdminRequestError("response");
        setRecords(current=>current.map(record=>record.id===file.id?{...record,state:"REJECTED"}:record));
        onMessage("Dosya reddedildi. Taslakta kullanılıyorsa bağlantısını kaldırıp taslağı kaydedin. Dosya silinmedi.");
      }catch(error){onMessage(error instanceof z.ZodError?adminRequestMessage(new AdminRequestError("response"),""):adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Dosya durumu değişti. Güncel listeyi kontrol edin.":"Dosya reddedilemedi. İnceleme yetkinizi ve servis durumunu kontrol edin."));}finally{onBusy(false);}
    }}><PanelIcon name="edit"/>Dosyayı reddet</button>}</li>)}</ul>}
    {open&&<nav aria-label="PDF dosya sayfaları"><button type="button" onClick={()=>void load([undefined])}><PanelIcon name="edit"/>İlk sayfa</button><button type="button" disabled={history.length===1} onClick={()=>void load(history.slice(0,-1))}><PanelIcon name="edit"/>Önceki</button><span> Sayfa {history.length} </span><button type="button" disabled={!nextCursor} onClick={()=>{if(nextCursor)void load([...history,nextCursor]);}}><PanelIcon name="edit"/>Sonraki</button></nav>}
  </div>;
}
