import { redirect } from "next/navigation";
import { currentAdministrator,managementOrganisations } from "../../../lib/setup-service";
import OrganisationManager from "../../../components/organisation-manager";
export default async function Organisations(){if(!await currentAdministrator())redirect("/");let provinces:Awaited<ReturnType<typeof managementOrganisations>>;try{provinces=await managementOrganisations();}catch{return <main className="workspace-main"><h1>Teşkilatlar yüklenemedi</h1><p>Yetki, servis veya kayıt şemasını kontrol edin.</p><a href="/yonetim">Yönetime dön</a></main>;}return <main className="workspace-main"><h1>Teşkilatlar</h1><OrganisationManager provinces={provinces}/><a href="/yonetim">Yönetime dön</a></main>;}
