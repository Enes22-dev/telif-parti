"use client";
import PanelIcon from "./panel-icon";
import { useState,useEffect } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
const savedSchema=z.object({id:z.string().uuid(),version:z.number().int().positive()}).strict();
import MediaUpload from "./media-upload";
import { entrySchema,type Entry } from "@cem/core";
type Saved={entry:Entry;version:number};
function localDate(value:string){if(!value)return "";const date=new Date(value);if(Number.isNaN(date.getTime()))return "";const pad=(number:number)=>String(number).padStart(2,"0");return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;}
export default function ContentEditor({scope,records,canWrite,canPublish,initialKind}:{initialKind?:Entry["kind"];scope:string;records:Saved[];canWrite:boolean;canPublish:boolean}){
  const router=useRouter();
  const fresh:Entry={slug:"",title:"",summary:"",body:[""],kind:initialKind??"haber",category:"",published:false,publishedAt:"",image:"square"};
  const [entry,setEntry]=useState(fresh),[version,setVersion]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[savedEntry,setSavedEntry]=useState(JSON.stringify(fresh));
  useEffect(()=>{if(JSON.stringify(entry)===savedEntry)return;const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[entry,savedEntry]);
  function select(value:string){if(JSON.stringify(entry)!==savedEntry&&!window.confirm("Kaydedilmemiş değişiklikleriniz var. Kaydı değiştirip bu değişiklikleri bırakmak istiyor musunuz?"))return;const record=records.find(item=>`${item.entry.kind}:${item.entry.slug}`===value);setEntry(record?.entry??fresh);setSavedEntry(JSON.stringify(record?.entry??fresh));setVersion(record?.version??0);setMessage("");}
  return <section className="editor-card"><h2><PanelIcon name="edit"/>İçerik düzenleyici</h2><p>Kapsam: {scope}. Haber ve gündem ayrı türler olarak kaydedilir.</p><label htmlFor="record"><PanelIcon name="edit"/>Kayıt</label><select id="record" disabled={busy} value={version>0?`${entry.kind}:${entry.slug}`:""} onChange={event=>select(event.target.value)}><option value="">Yeni içerik</option>{version>0&&!records.some(record=>record.entry.kind===entry.kind&&record.entry.slug===entry.slug)&&<option value={`${entry.kind}:${entry.slug}`}>{entry.title} — {entry.kind}</option>}{records.map(record=><option key={`${record.entry.kind}:${record.entry.slug}`} value={`${record.entry.kind}:${record.entry.slug}`}>{record.entry.title} — {record.entry.kind}</option>)}</select>
    <form onSubmit={async event=>{event.preventDefault();if(busy)return;const parsed=entrySchema.safeParse(entry);if(!parsed.success){setMessage(parsed.error.issues.map(issue=>`${issue.path.join(".")}: ${issue.message}`).join(" · "));return;}setBusy(true);setMessage("");try{const result=savedSchema.parse(await requestAdminJson("/api/cms/content",{scope,entry:parsed.data,expectedVersion:version}));if(result.version!==version+1)throw new AdminRequestError("response");setVersion(result.version);setSavedEntry(JSON.stringify(entry));router.refresh();setMessage("Veritabanına kaydedildi. Yayınlanmış kayıtlar canlı içerik bağlantısı açık olduğunda sitede görünür.");}catch(error){setMessage(adminRequestMessage(error,"Kayıt tamamlanamadı. Yetki veya sürüm çakışması olabilir; bilgilerinizi kaybetmeden mevcut kaydı kontrol edin."));}finally{setBusy(false);}}}>
      <fieldset disabled={!canWrite||busy}>
        <label htmlFor="kind"><PanelIcon name="edit"/>İçerik türü</label><select id="kind" value={entry.kind} disabled={version>0} onChange={event=>setEntry({...entry,kind:event.target.value as Entry["kind"]})}><option value="haber">Haber</option><option value="gundem">Gündem</option><option value="politika">Politika</option><option value="kisi">Kadro</option></select>
        <label htmlFor="slug"><PanelIcon name="edit"/>Bağlantı kısa adı</label><input id="slug" value={entry.slug} disabled={version>0} onChange={event=>setEntry({...entry,slug:event.target.value})} required/>
        <label htmlFor="title"><PanelIcon name="edit"/>Başlık</label><input id="title" value={entry.title} onChange={event=>setEntry({...entry,title:event.target.value})} required/>
        <label htmlFor="summary"><PanelIcon name="edit"/>Özet</label><textarea id="summary" value={entry.summary} onChange={event=>setEntry({...entry,summary:event.target.value})} required/>
        <label htmlFor="body"><PanelIcon name="search"/>Metin (her satır bir paragraf)</label><textarea id="body" rows={8} value={entry.body.join("\n")} onChange={event=>setEntry({...entry,body:event.target.value.split("\n")})} required/>
        <label htmlFor="category"><PanelIcon name="edit"/>Kategori</label><input id="category" value={entry.category} onChange={event=>setEntry({...entry,category:event.target.value})} required/>
        <MediaUpload label="İçerik görseli" scope={scope} value={entry.mediaId} onChange={mediaId=>setEntry(current=>({...current,mediaId}))} onBusy={setBusy} onMessage={setMessage}/>
        <label htmlFor="published"><PanelIcon name="edit"/>Yayım durumu</label><select id="published" value={String(entry.published)} disabled={!canPublish} onChange={event=>setEntry({...entry,published:event.target.value==="true"})}><option value="false">Taslak</option><option value="true">Yayınlanmış</option></select>
        <label htmlFor="date"><PanelIcon name="edit"/>Yayım tarihi ve saati (cihazınızın saat dilimi)</label><input id="date" type="datetime-local" required value={localDate(entry.publishedAt)} onChange={event=>setEntry({...entry,publishedAt:event.target.value?new Date(event.target.value).toISOString():""})}/>
        <button disabled={!canWrite||busy||(!canPublish&&entry.published)}><PanelIcon name="edit"/>{busy?"Kaydediliyor…":"Veritabanına kaydet"}</button>
      </fieldset><p role="status" aria-live="polite">{message}</p><p>Yeni kayıtların listede görünmesi için kaydı tamamladıktan sonra sayfayı yenileyin.</p>
    </form></section>;
}


