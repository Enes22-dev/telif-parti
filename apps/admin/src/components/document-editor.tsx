"use client";
import PanelIcon from "./panel-icon";
import { useState,useEffect } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { documentDraftSchema,type DocumentDraft } from "@cem/core/documents";
import DocumentFilePicker from "./document-file-picker";
import { requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";

const savedSchema=z.object({id:z.string().uuid(),version:z.number().int().positive()}).strict();
type Saved={document:DocumentDraft;version:number};
export default function DocumentEditor({records,categories,canWrite,canReview=false}:{records:Saved[];categories:{id:string;label:string}[];canWrite:boolean;canReview?:boolean}){
  const router=useRouter(),fresh:DocumentDraft={slug:"",title:"",summary:"",categoryId:categories[0]?.id??""};
  const [documentValue,setDocument]=useState(fresh),[version,setVersion]=useState(0),[selected,setSelected]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[savedDocument,setSavedDocument]=useState(JSON.stringify(fresh));
  useEffect(()=>{if(JSON.stringify(documentValue)===savedDocument)return;const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[documentValue,savedDocument]);
  return <section className="editor-card"><h2><PanelIcon name="edit"/>Belge taslakları</h2><p>PDF dosyaları inceleme kuyruğuna alınır; yetkili inceleyici özel indirme yapabilir. Güvenlik onayı ve yayın hattı henüz açık değil. Taslaklar kamusal sitede görünmez.</p>
    <label htmlFor="document-record"><PanelIcon name="edit"/>Taslak seçimi</label><select id="document-record" value={selected} disabled={busy} onChange={event=>{if(JSON.stringify(documentValue)!==savedDocument&&!window.confirm("Kaydedilmemiş belge değişiklikleriniz var. Taslağı değiştirmek istiyor musunuz?"))return;const slug=event.target.value,record=records.find(value=>value.document.slug===slug);setSelected(slug);setDocument(record?.document??fresh);setSavedDocument(JSON.stringify(record?.document??fresh));setVersion(record?.version??0);setMessage("");}}><option value="">Yeni belge</option>{selected&&!records.some(record=>record.document.slug===selected)&&<option value={selected}>{documentValue.title}</option>}{records.map(record=><option key={record.document.slug} value={record.document.slug}>{record.document.title}</option>)}</select>
    <form onSubmit={async event=>{event.preventDefault();if(busy||!canWrite)return;const parsed=documentDraftSchema.safeParse(documentValue);if(!parsed.success){setMessage("Başlık, kısa ad ve kategori bilgilerini kontrol edin.");return;}
      setBusy(true);setMessage("");try{
        const result=savedSchema.parse(await requestAdminJson("/api/cms/document",{scope:"central",document:parsed.data,expectedVersion:version}));
        if(result.version!==version+1)throw new AdminRequestError("response");setVersion(result.version);setSavedDocument(JSON.stringify(documentValue));setSelected(parsed.data.slug);setMessage("Taslak veritabanına kaydedildi. Henüz yayımlanmadı.");router.refresh();
      }catch(error){setMessage(error instanceof z.ZodError?"Beklenmeyen yanıt.":adminRequestMessage(error,error instanceof AdminRequestError&&error.status===409?"Taslak başka bir işlemle değişti veya bu kısa ad kullanılıyor. Bilgilerinizi koruyup güncel kaydı kontrol edin.":"Taslak kaydedilemedi. Kategori, yetki ve servis durumunu kontrol edin."));}finally{setBusy(false);}
    }}><fieldset disabled={!canWrite||busy}>
      <label htmlFor="document-slug"><PanelIcon name="edit"/>Bağlantı kısa adı</label><input id="document-slug" value={documentValue.slug} disabled={version>0} maxLength={100} required onChange={event=>setDocument({...documentValue,slug:event.target.value})}/>
      <label htmlFor="document-title"><PanelIcon name="edit"/>Belge başlığı</label><input id="document-title" value={documentValue.title} maxLength={160} required onChange={event=>setDocument({...documentValue,title:event.target.value})}/>
      <label htmlFor="document-summary"><PanelIcon name="edit"/>Açıklama</label><textarea id="document-summary" value={documentValue.summary} maxLength={1000} onChange={event=>setDocument({...documentValue,summary:event.target.value})}/>
      </fieldset><fieldset disabled={busy}><DocumentFilePicker canWrite={canWrite} canReview={canReview} value={documentValue.fileId} onChange={fileId=>setDocument(current=>({...current,fileId}))} onBusy={setBusy} onMessage={setMessage}/></fieldset><fieldset disabled={!canWrite||busy}>
      <label htmlFor="document-category"><PanelIcon name="filter"/>Belge filtresi</label><select id="document-category" value={documentValue.categoryId} onChange={event=>setDocument({...documentValue,categoryId:event.target.value})}>{!categories.some(category=>category.id===documentValue.categoryId)&&<option value={documentValue.categoryId}>Kaldırılmış kategori — yeni filtre seçin</option>}{categories.map(category=><option key={category.id} value={category.id}>{category.label}</option>)}</select>
      <button disabled={!canWrite||busy}><PanelIcon name="edit"/>{busy?"Kaydediliyor…":"Taslağı kaydet"}</button>
    </fieldset><p role="status" aria-live="polite">{message}</p></form>
  </section>;
}
