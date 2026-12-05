"use client";
import PanelIcon from "./panel-icon";
import { useState,useEffect } from "react";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage,AdminRequestError } from "../lib/admin-request";
const savedSchema=z.object({recordId:z.string(),version:z.number().int().positive()}).strict();
import { officeSchema,emptyOffice } from "@cem/core/organisation";
import { effectiveActive } from "@cem/core/security";
import MediaUpload from "./media-upload";
import DistrictCreator from "./district-creator";
type Office=typeof officeSchema._output;
type District={slug:string;name:string;active:boolean|null;version:number;office:Office};
type Province={code:string;name:string;active:boolean|null;version:number;office:Office;districts:District[];canSave:boolean};
export default function OrganisationManager({provinces}:{provinces:Province[]}){
  const [code,setCode]=useState(provinces[0]?.code??""),[slug,setSlug]=useState(""),[office,setOffice]=useState<Office>(provinces[0]?.office??emptyOffice),[active,setActive]=useState<boolean|null>(provinces[0]?.active??null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [latitude,setLatitude]=useState(String(provinces[0]?.office.location?.latitude??"")),[longitude,setLongitude]=useState(String(provinces[0]?.office.location?.longitude??""));
  const [provinceVersion,setProvinceVersion]=useState(provinces[0]?.version??1),[districtVersion,setDistrictVersion]=useState<number|null>(null);
  const [districtDirty,setDistrictDirty]=useState(false);
  const province=provinces.find(value=>value.code===code);
  useEffect(()=>{const guard=(event:BeforeUnloadEvent)=>{const row=slug?province?.districts.find(value=>value.slug===slug):province,original=row?.office??emptyOffice;const changed=districtDirty||JSON.stringify(office)!==JSON.stringify(original)||active!==(row?.active??null)||latitude!==String(original.location?.latitude??"")||longitude!==String(original.location?.longitude??"");if(changed){event.preventDefault();event.returnValue="";}};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[office,active,latitude,longitude,districtDirty,slug,province]);
  const locationPreview=latitude.trim()&&longitude.trim()?officeSchema.shape.location.safeParse({latitude:Number(latitude),longitude:Number(longitude)}):null;
  function canLeave(){
    const row=slug?province?.districts.find(value=>value.slug===slug):province;
    const original=row?.office??emptyOffice;
    const changed=districtDirty||JSON.stringify(office)!==JSON.stringify(original)||active!==(row?.active??null)||latitude!==String(original.location?.latitude??"")||longitude!==String(original.location?.longitude??"");
    return !changed||window.confirm("Kaydedilmemiş başkanlık değişiklikleriniz var. Seçimi değiştirmek istiyor musunuz?");
  }
  function selectProvince(value:string){if(!canLeave())return;setDistrictDirty(false);const row=provinces.find(item=>item.code===value);setProvinceVersion(row?.version??1);setDistrictVersion(null);setLatitude(String(row?.office.location?.latitude??""));setLongitude(String(row?.office.location?.longitude??""));setCode(value);setSlug("");setOffice(row?.office??emptyOffice);setActive(row?.active??null);setMessage("");}
  function selectDistrict(value:string){if(!canLeave())return;const row=province?.districts.find(item=>item.slug===value);setDistrictVersion(row?.version??null);setLatitude(String((row?.office??province?.office)?.location?.latitude??""));setLongitude(String((row?.office??province?.office)?.location?.longitude??""));setSlug(value);setOffice(row?.office??province?.office??emptyOffice);setActive(row?row.active:province?.active??null);setMessage("");}
  if(!province)return <p>Görüntüleyebileceğiniz kayıtlı il bulunmuyor. Operatör il kataloğunu ve açık il izinlerini kontrol etmelidir.</p>;
  const status=slug?effectiveActive(province.active,active):active;
  return <section className="editor-card"><h2><PanelIcon name="edit"/>İl ve ilçe başkanlıkları</h2><label htmlFor="province"><PanelIcon name="edit"/>İl</label><select id="province" value={code} onChange={event=>selectProvince(event.target.value)} disabled={busy}>{provinces.map(value=><option key={value.code} value={value.code}>{value.code} {value.name}</option>)}</select><label htmlFor="district"><PanelIcon name="edit"/>Başkanlık</label><select id="district" value={slug} onChange={event=>selectDistrict(event.target.value)} disabled={busy}><option value="">İl başkanlığı</option>{province.districts.map(value=><option key={value.slug} value={value.slug}>{value.name}</option>)}</select>
    <p>Görünür durum: {status===null?"Bilinmiyor":status?"Aktif":"Pasif"}.</p>{!province.districts.length&&<p>Bu il için doğrulanmış ilçe kataloğu henüz yüklenmedi.</p>}
    <DistrictCreator key={code} provinceCode={code} provinceVersion={provinceVersion} disabled={busy||!province.canSave} onBusy={setBusy} onCreated={setProvinceVersion} onDirty={setDistrictDirty}/>
    <form onSubmit={async event=>{event.preventDefault();if(busy||!province.canSave)return;const parsed=officeSchema.safeParse({...office,location:latitude===""&&longitude===""?null:latitude!==""&&longitude!==""?{latitude:Number(latitude),longitude:Number(longitude)}:undefined});if(!parsed.success){setMessage(parsed.error.issues.map(issue=>issue.message).join(" · "));return;}setBusy(true);setMessage("");try{const expectedVersion=slug?districtVersion:provinceVersion;const result=savedSchema.parse(await requestAdminJson("/api/cms/organisation",{provinceCode:code,...(slug?{districtSlug:slug}:{}),active,office:parsed.data,expectedVersion}));if(expectedVersion===null||result.version!==expectedVersion+1||(!slug?result.recordId!==code:!z.string().uuid().safeParse(result.recordId).success))throw new AdminRequestError("response");window.location.reload();}catch(error){setMessage(adminRequestMessage(error,"Kayıt tamamlanamadı. Bilgilerinizi koruyup yetki, il durumu veya kayıt sürümünü kontrol edin."));}finally{setBusy(false);}}}>
      <fieldset disabled={busy||!province.canSave}><label htmlFor="active"><PanelIcon name="edit"/>Başkanlık durumu</label><select id="active" value={String(active)} onChange={event=>setActive(event.target.value==="null"?null:event.target.value==="true")}><option value="null">Bilinmiyor</option><option value="true" disabled={!!slug&&province.active===false}>Aktif</option><option value="false">Pasif</option></select>
        {!slug&&active===false&&<p>Kaydettiğinizde bu ilin bütün ilçeleri aynı veritabanı işleminde pasife alınır. İl yeniden açılınca ilçeler otomatik açılmaz.</p>}
        {(["president","bio","email","address"] as const).map(field=><div key={field}><label htmlFor={`office-${field}`}><PanelIcon name="edit"/>{({president:"Başkanın adı ve soyadı",bio:"Başkan hakkında",email:"E-posta",address:"Başkanlık adresi"})[field]}</label>{field==="bio"||field==="address"?<textarea id={`office-${field}`} value={office[field]??""} onChange={event=>setOffice({...office,[field]:event.target.value||null})}/>:<input id={`office-${field}`} type={field==="email"?"email":"text"} value={office[field]??""} onChange={event=>setOffice({...office,[field]:event.target.value||null})}/>}</div>)}
        <MediaUpload label="Başkan fotoğrafı" scope={`il:${code}`} value={office.photoMediaId} onChange={photoMediaId=>setOffice(current=>({...current,photoMediaId}))} onBusy={setBusy} onMessage={setMessage}/>
        {!slug&&<><MediaUpload label="İl başkanlığı banner görseli" scope={`il:${code}`} value={office.bannerMediaId} onChange={bannerMediaId=>setOffice(current=>({...current,bannerMediaId}))} onBusy={setBusy} onMessage={setMessage}/><label htmlFor="president-x"><PanelIcon name="edit"/>Başkanın X kullanıcı adı (@ olmadan)</label><input id="president-x" maxLength={15} value={office.xHandle??""} onChange={event=>setOffice({...office,xHandle:event.target.value||null})}/><p>Profil bağlantısı gösterilir. Son paylaşımların aktarımı için resmî API erişimi henüz bağlı değil.</p></>}
        <h3><PanelIcon name="edit"/>Başkanlık konumu</h3><p>Doğrulanmış büro koordinatlarını girin. Haritadan doğrudan konum seçimi henüz bağlı değil.</p>
        <label htmlFor="office-latitude"><PanelIcon name="edit"/>Enlem</label><input id="office-latitude" type="number" min={-90} max={90} step="any" value={latitude} onChange={event=>setLatitude(event.target.value)}/>
        <label htmlFor="office-longitude"><PanelIcon name="edit"/>Boylam</label><input id="office-longitude" type="number" min={-180} max={180} step="any" value={longitude} onChange={event=>setLongitude(event.target.value)}/>
        {locationPreview?.success&&locationPreview.data&&<a target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${locationPreview.data.latitude}&mlon=${locationPreview.data.longitude}#map=16/${locationPreview.data.latitude}/${locationPreview.data.longitude}`}>Konumu haritada kontrol et ↗</a>}
        {(latitude||longitude)&&<button type="button" onClick={()=>{setLatitude("");setLongitude("");}}><PanelIcon name="trash"/>Konumu kaldır</button>}
        <button disabled={busy||!province.canSave}><PanelIcon name="edit"/>{busy?"Kaydediliyor…":"Başkanlığı kaydet"}</button>
      </fieldset><p role="status" aria-live="polite">{message}</p>
    </form></section>;
}



