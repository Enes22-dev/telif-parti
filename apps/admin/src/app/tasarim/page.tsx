import { OrganisationEditor } from "../../components/organisation-editor";
import { notFound } from "next/navigation";
import { designPreviewEnabled } from "../../lib/design-preview";
import { DesignEditor } from "../../components/design-editor";

export default async function DesignPage({searchParams}:{searchParams:Promise<{bolum?:string}>}) {
  if(!designPreviewEnabled())notFound();
  const {bolum}=await searchParams;
  const selected=bolum??"sayfalar";
  if(selected==="teskilatlar")return <OrganisationEditor/>;
  if(!["sayfalar","haberler","belgeler"].includes(selected))notFound();
  return <DesignEditor key={selected} section={selected as "sayfalar"|"haberler"|"belgeler"}/>;
}
