import { redirect } from "next/navigation";
import { currentAdministrator,managementSettings } from "../../../lib/setup-service";
import SettingsEditor from "../../../components/settings-editor";
export default async function Pages({searchParams}:{searchParams:Promise<{scope?:string;bolum?:string}>}){
  const account=await currentAdministrator();if(!account)redirect("/");
  const query=await searchParams;const section=query.bolum??"sayfalar";if(section==="filtreler")redirect("/yonetim/belge-filtreleri");if(!["sayfalar","gorsel","menuler","kimlik","metinler","filtreler"].includes(section))return <main className="workspace-main"><h1>Ayar bölümü bulunamadı</h1><a href="/yonetim/sayfalar">Sayfalara dön</a></main>;
  const scopes=account.grants.filter(grant=>grant.permission==="READ").map(grant=>grant.scope),scope=(await searchParams).scope??scopes[0];
  if(!scope||!scopes.includes(scope))return <main className="workspace-main"><h1>Ayar erişimi yok</h1><a href="/yonetim">Yönetime dön</a></main>;
  let data:Awaited<ReturnType<typeof managementSettings>>;try{data=await managementSettings(scope);}catch{return <main className="workspace-main"><h1>Ayarlar yüklenemedi</h1><a href="/yonetim">Yönetime dön</a></main>;}
  return <main className="workspace-main"><h1>Sayfalar ve filtreler</h1><nav>{scopes.map(value=><a key={value} href={`/yonetim/sayfalar?scope=${encodeURIComponent(value)}`}>{value} </a>)}</nav><SettingsEditor initialSection={section} key={`${scope}:${section}`} scope={scope} initial={data.settings} initialVersion={data.version} canSave={account.grants.some(grant=>grant.scope===scope&&grant.permission==="WRITE")&&account.grants.some(grant=>grant.scope===scope&&grant.permission==="PUBLISH")}/><a href="/yonetim">Yönetime dön</a></main>;
}
