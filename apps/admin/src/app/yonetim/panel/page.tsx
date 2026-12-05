import {redirect} from "next/navigation";
import {currentAdministrator} from "../../../lib/setup-service";
import PanelStart from "../../../components/panel-start";
export default async function Page(){if(!await currentAdministrator())redirect("/");return <PanelStart live/>;}
