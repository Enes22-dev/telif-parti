import {EditorialArchive} from "@/components/editorial-pages";
import type {Query} from "@/components/pages";
export const metadata={title:"Tüm Deneme Haberleri | (Telif)-Parti"};
export default async function Page({searchParams}:{searchParams:Promise<Query>}){return <EditorialArchive name="deneme-haber" query={await searchParams}/>;}
