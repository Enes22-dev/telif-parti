import {redirect} from "next/navigation";
import {currentAdministrator} from "../../../lib/setup-service";
import BannerManager from "../../../components/banner-manager";
export default async function HomeManagement(){const account=await currentAdministrator();if(!account)redirect("/");const canWrite=["WRITE","PUBLISH"].every(permission=>account.grants.some(g=>g.scope==="central"&&g.permission===permission));return <main className="workspace-main"><BannerManager live canWrite={canWrite}/></main>;}
