import {getContent} from "@/lib/content";
import {redirect} from "next/navigation";
export default async function Page(){const content=await getContent(),url=content.workspace?.pdfs.statute;if(url)redirect(url);return <div className="page-content compact-page"><h1>Parti Tüzüğü</h1><p>Belge henüz yayımlanmadı.</p></div>;}
