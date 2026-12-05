import {ArticleDetail} from "@/components/editorial-pages";
export default async function Page({params}:{params:Promise<{slug:string}>}){return <ArticleDetail slug={(await params).slug}/>;}
