import SocialAgenda from "@/components/social-agenda";
import { ContentPage, type Query } from "@/components/pages";
export default async function Page({searchParams}:{searchParams:Promise<Query>}) {return <><ContentPage name="gundem" query={await searchParams}/><SocialAgenda/></>;}
