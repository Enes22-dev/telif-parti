import { redirect } from "next/navigation";
import { currentAdministrator,managementEntries } from "../../../lib/setup-service";
import ContentEditor from "../../../components/content-editor";
import ManagementListNavigation from "../../../components/management-list-navigation";
import { managementListSchema } from "@cem/core/management";
export default async function Contents({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const account=await currentAdministrator();if(!account)redirect("/");
  const scopes=account.grants.filter(grant=>grant.permission==="READ").map(grant=>grant.scope),raw=await searchParams,requested=raw.scope,scope=typeof requested==="string"?requested:scopes[0];
  if(!scope||!scopes.includes(scope))return <main className="workspace-main"><h1>İçerik erişimi yok</h1><a href="/yonetim">Yönetime dön</a></main>;
  const parsed=managementListSchema.safeParse({...raw,scope:requested??scope});
  if(!parsed.success)return <main className="workspace-main"><h1>Liste isteği geçersiz</h1><p>Arama, tür veya sayfa bilgisini kontrol edin.</p><a href={`/yonetim/icerikler?scope=${encodeURIComponent(scope)}`}>İlk sayfaya dön</a></main>;
  let page:Awaited<ReturnType<typeof managementEntries>>;
  try{page=await managementEntries(parsed.data);}catch{return <main className="workspace-main"><h1>İçerikler yüklenemedi</h1><p>Servis/yetki durumunu kontrol edin. Liste değişmişse ilk sayfadan yeniden başlayın.</p><a href={`/yonetim/icerikler?scope=${encodeURIComponent(scope)}`}>İlk sayfaya dön</a></main>;}
  return <div className="workspace"><main className="workspace-main workspace-body"><h1>İçerikler</h1><nav>{scopes.map(value=><a key={value} href={`/yonetim/icerikler?scope=${encodeURIComponent(value)}`}>{value} </a>)}</nav><ManagementListNavigation path="/yonetim/icerikler" query={parsed.data} count={page.records.length} nextCursor={page.nextCursor} invalidRecords={page.invalidRecords}/><ContentEditor key={JSON.stringify(parsed.data)} scope={scope} initialKind={parsed.data.kind} records={page.records} canWrite={account.grants.some(grant=>grant.scope===scope&&grant.permission==="WRITE")} canPublish={account.grants.some(grant=>grant.scope===scope&&grant.permission==="PUBLISH")}/><a href="/yonetim">Yönetime dön</a></main></div>;
}
