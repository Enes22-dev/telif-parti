import { DetailPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{slug:string}>}) {return <DetailPage kind="gundem" slug={(await params).slug}/>;}
