import {redirect} from "next/navigation";
import {currentPanelAccount} from "../../lib/setup-service";
import PanelStart from "../../components/panel-start";
export default async function Page(){const a=await currentPanelAccount();if(!a)redirect('/');return <PanelStart live restricted={a.role!=='ADMIN'||(process.env.CEM_PANEL_PORTAL??'management')!=='management'} moderator={process.env.CEM_PANEL_PORTAL==='moderator'} portalLabel={process.env.CEM_PANEL_PORTAL==='author'?'Yazar':process.env.CEM_PANEL_PORTAL==='moderator'?'Moderatör':'Yönetim'}/>;}
