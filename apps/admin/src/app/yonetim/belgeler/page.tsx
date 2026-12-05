import { redirect } from "next/navigation";
import { currentAdministrator,managementDocuments,managementSettings } from "../../../lib/setup-service";
import DocumentEditor from "../../../components/document-editor";
import ManagementListNavigation from "../../../components/management-list-navigation";
import { documentListSchema } from "@cem/core/management";
export default async function DocumentsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const account=await currentAdministrator();if(!account)redirect("/");
  if(!account.grants.some(grant=>grant.scope==="central"&&grant.permission==="READ"))return <main className="workspace-main"><h1>Belge erişimi yok</h1><a href="/yonetim">Yönetime dön</a></main>;
  const raw=await searchParams,parsed=documentListSchema.safeParse({...raw,scope:raw.scope??"central"});
  if(!parsed.success)return <main className="workspace-main"><h1>Liste isteği geçersiz</h1><a href="/yonetim/belgeler">İlk sayfaya dön</a></main>;
  try{
    const [page,settings]=await Promise.all([managementDocuments(parsed.data),managementSettings("central")]);
    return <div className="workspace"><main className="workspace-main workspace-body"><h1>Belge yönetimi</h1><ManagementListNavigation path="/yonetim/belgeler" query={parsed.data} count={page.records.length} nextCursor={page.nextCursor} invalidRecords={page.invalidRecords} documents/><DocumentEditor key={JSON.stringify(parsed.data)} records={page.records} categories={settings.settings.documentCategories} canReview={account.grants.some(grant=>grant.scope==="central"&&grant.permission==="PUBLISH")} canWrite={account.grants.some(grant=>grant.scope==="central"&&grant.permission==="WRITE")}/><p><a href="/yonetim/belge-filtreleri">Belge filtrelerini düzenle</a></p><a href="/yonetim">Yönetime dön</a></main></div>;
  }catch{return <main className="workspace-main"><h1>Belgeler yüklenemedi</h1><p>Servis durumunu kontrol edin. Liste değişmişse ilk sayfadan yeniden başlayın.</p><a href="/yonetim/belgeler">İlk sayfaya dön</a></main>;}
}
