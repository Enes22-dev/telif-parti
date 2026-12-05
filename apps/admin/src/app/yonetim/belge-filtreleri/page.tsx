import {redirect} from "next/navigation";
import {currentAdministrator,managementSettings} from "../../../lib/setup-service";
import SettingsEditor from "../../../components/settings-editor";
export default async function DocumentFiltersPage(){
 const account=await currentAdministrator();if(!account)redirect("/");
 if(!account.grants.some(grant=>grant.scope==="central"&&grant.permission==="READ"))return <main className="workspace-main"><h1>Belge filtrelerine erişim yok</h1></main>;
 let data:Awaited<ReturnType<typeof managementSettings>>;try{data=await managementSettings("central");}catch{return <main className="workspace-main"><h1>Belge filtreleri yüklenemedi</h1></main>;}
 const canSave=["WRITE","PUBLISH"].every(permission=>account.grants.some(grant=>grant.scope==="central"&&grant.permission===permission));
 return <main className="workspace-main"><p className="panel-breadcrumb">Dosyalar ve teşkilat / Belge filtreleri</p><h1>Belge filtreleri</h1><SettingsEditor onlySection="filtreler" scope="central" initial={data.settings} initialVersion={data.version} canSave={canSave}/></main>;
}
