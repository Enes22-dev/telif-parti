import { notFound } from "next/navigation";
import { designPreviewEnabled } from "../../../lib/design-preview";
import ManagementListNavigation from "../../../components/management-list-navigation";
import ContentEditor from "../../../components/content-editor";
import { managementListSchema,managementPageSize } from "@cem/core/management";
import type { Entry } from "@cem/core";

export default async function RecordListPreview({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  if(!designPreviewEnabled())notFound();
  const raw=await searchParams,parsed=managementListSchema.safeParse({...raw,scope:raw.scope??"central"});
  if(!parsed.success||parsed.data.scope!=="central")return <main className="workspace-main"><h1>Liste isteği geçersiz</h1><a href="/tasarim/kayitlar">İlk sayfaya dön</a></main>;
  const query=parsed.data;
  const fixtures=Array.from({length:121},(_,index)=>{
    const number=121-index,id=`00000000-0000-4000-8000-${String(number).padStart(12,"0")}`;
    const entry:Entry={slug:`sentetik-kayit-${number}`,title:`Sentetik kayıt ${String(number).padStart(3,"0")}`,summary:"Yalnız liste denemesi; gerçek parti içeriği değildir.",body:["Sentetik önizleme metni."],kind:(["haber","gundem","politika","kisi"] as const)[index%4],category:"Deneme",published:false,publishedAt:"2026-10-05T00:00:00Z",image:"square"};
    return {id,entry,version:1};
  }).filter(row=>(!query.kind||row.entry.kind===query.kind)&&(!query.q||row.entry.title.toLocaleLowerCase("tr-TR").includes(query.q.toLocaleLowerCase("tr-TR"))));
  const cursor=query.after?fixtures.findIndex(row=>row.id===query.after):-1;
  if(query.after&&cursor<0)return <main className="workspace-main"><h1>Liste isteği geçersiz</h1><a href="/tasarim/kayitlar">İlk sayfaya dön</a></main>;
  const start=cursor+1,visible=fixtures.slice(start,start+managementPageSize),nextCursor=fixtures.length>start+managementPageSize?visible[visible.length-1].id:null;
  return <div className="workspace"><main className="workspace-main workspace-body"><h1>Kayıt listesi önizlemesi</h1><div className="preview-notice">121 sentetik kayıt. Gerçek veritabanına bağlanmaz; yalnız arama/sayfalama ve kayıt seçimi denenir. Kaydetme kapalıdır.</div><p><a href="/tasarim/akislar">Yönetim akışlarına dön</a></p>
    <ManagementListNavigation path="/tasarim/kayitlar" query={query} count={visible.length} nextCursor={nextCursor} invalidRecords={0}/><ContentEditor key={JSON.stringify(query)} scope="central" records={visible.map(({entry,version})=>({entry,version}))} canWrite={false} canPublish={false}/>
  </main></div>;
}
