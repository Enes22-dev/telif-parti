import { redirect } from "next/navigation";
import { currentAdministrator,managementMedia } from "../../../lib/setup-service";
import { fileLibraryQuerySchema } from "@cem/core/file-library";
import MediaManager from "../../../components/media-manager";
export default async function MediaPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const account=await currentAdministrator();if(!account)redirect("/");
  const scopes=account.grants.filter(grant=>grant.permission==="READ").map(grant=>grant.scope),params=await searchParams;
  const parsed=fileLibraryQuerySchema.safeParse({...params,scope:params.scope??scopes[0]});
  if(!parsed.success||!scopes.includes(parsed.data.scope))return <main className="workspace-main"><h1>Görsel erişimi veya liste parametresi geçersiz</h1><a href="/yonetim/gorseller">İlk sayfaya dön</a></main>;
  const {scope,after}=parsed.data;let page:Awaited<ReturnType<typeof managementMedia>>;
  const first=`/yonetim/gorseller?scope=${encodeURIComponent(scope)}`;
  try{page=await managementMedia(scope,after);}catch{return <main className="workspace-main"><h1>Görseller yüklenemedi</h1><p>Başlangıç kaydı değişmiş veya erişiminiz sona ermiş olabilir.</p><a href={first}>İlk sayfaya dön</a></main>;}
  return <div className="workspace"><main className="workspace-main workspace-body"><h1>Görsel yönetimi</h1><nav>{scopes.map(value=><a key={value} href={`/yonetim/gorseller?scope=${encodeURIComponent(value)}`}>{value} </a>)}</nav><nav aria-label="Görsel yönetimi sayfaları">{after&&<a href={first}>İlk sayfaya dön</a>}{page.nextCursor&&<a href={`${first}&after=${encodeURIComponent(page.nextCursor)}`}>Daha eski görseller</a>}</nav><MediaManager key={scope} scope={scope} records={page.records} canWrite={account.grants.some(grant=>grant.scope===scope&&grant.permission==="WRITE")}/><a href="/yonetim">Yönetime dön</a></main></div>;
}
