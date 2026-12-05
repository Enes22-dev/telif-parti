import {getContent} from "@/lib/content";
import {notFound} from "next/navigation";
import {StoryDetail} from "@/components/workspace-content";
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params,s=(await getContent()).workspace?.stories.find(s=>s.kind==="faaliyet"&&s.slug===slug);if(!s)notFound();return <StoryDetail story={s}/>;}
