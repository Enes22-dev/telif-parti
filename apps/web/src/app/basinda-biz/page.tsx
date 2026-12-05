import type {Metadata} from "next";
import {EditorialArchive} from "@/components/editorial-pages";
import type {Query} from "@/components/pages";
export const metadata:Metadata={title:"Basında Biz"};
export default async function Page({searchParams}:{searchParams:Promise<Query>}){return <EditorialArchive name="basinda-biz" query={await searchParams}/>;}
