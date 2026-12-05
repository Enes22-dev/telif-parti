import { ProvincePage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{il:string,ilce:string}>}) {const values=await params;return <ProvincePage slug={values.il} district={values.ilce}/>;}
