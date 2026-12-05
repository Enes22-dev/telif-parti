import { ContentPage, type Query } from "@/components/pages";
export default async function Page({searchParams}:{searchParams:Promise<Query>}) {return <ContentPage name="parti-hakkinda" query={await searchParams}/>;}
