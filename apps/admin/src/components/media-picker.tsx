"use client";
import { useEffect,useRef,useState } from "react";
import Image from "next/image";
import { mediaLibraryPageSchema } from "@cem/core/file-library";
import type { z } from "zod";
import { requestAdminLibrary,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
export default function MediaPicker({scope,onChange}:{scope:string;onChange:(id:string)=>void}){
  const [page,setPage]=useState<z.infer<typeof mediaLibraryPageSchema>>({records:[],nextCursor:null}),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[history,setHistory]=useState<(string|undefined)[]>([undefined]);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
  async function load(nextHistory:(string|undefined)[]){
    const taskController=new AbortController();controller.current?.abort();controller.current=taskController;
    setBusy(true);setMessage("");
    try{
      const parsed=mediaLibraryPageSchema.safeParse(await requestAdminLibrary("/api/media/library",scope,{after:nextHistory.at(-1),signal:taskController.signal}));if(!parsed.success)throw new AdminRequestError("response");if(taskController.signal.aborted)return;
      setPage(parsed.data);setHistory(nextHistory);setOpen(true);
    }catch(error){if(!taskController.signal.aborted)setMessage(adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Sayfanın başlangıç kaydı değişti. İlk sayfadan yeniden başlayın.":"Görsel listesi alınamadı. Yetki ve servis durumunu kontrol edin."));}
    finally{if(controller.current===taskController)setBusy(false);}
  }
  return <div className="media-picker"><button type="button" disabled={busy} onClick={()=>{if(open)setOpen(false);else void load([undefined]);}}>{busy?"Görseller alınıyor…":open?"Kütüphaneyi kapat":"Mevcut görsellerden seç"}</button><p role="status">{message}</p>
    {open&&<><p>Sayfa başına en fazla 24 görsel. Seçimin ardından kaydı kaydedin.</p>{!page.records.length&&<p>Kayıtlı görsel bulunmuyor.</p>}<ul className="media-library">{page.records.map(media=><li key={media.id}><Image unoptimized src={`/api/media/${media.id}`} width={160} height={100} alt=""/><p>{media.width} × {media.height} · {(media.bytes/1024).toFixed(1)} KiB</p><button type="button" disabled={busy} onClick={()=>{onChange(media.id);setOpen(false);}}>Bu görseli seç</button></li>)}</ul><nav aria-label="Görsel sayfaları"><button type="button" disabled={busy} onClick={()=>void load([undefined])}>İlk sayfa</button><button type="button" disabled={busy||history.length===1} onClick={()=>void load(history.slice(0,-1))}>Önceki</button><span> Sayfa {history.length} </span><button type="button" disabled={busy||!page.nextCursor} onClick={()=>{if(page.nextCursor)void load([...history,page.nextCursor]);}}>Sonraki</button></nav></>}
  </div>;
}
