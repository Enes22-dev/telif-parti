import { notFound } from "next/navigation";
import { designPreviewEnabled } from "../../../lib/design-preview";
import DocumentEditor from "../../../components/document-editor";
import OrganisationManager from "../../../components/organisation-manager";
import { emptyOffice } from "@cem/core/organisation";
import { defaultDocumentCategories } from "@cem/core/documents";
import ContentEditor from "../../../components/content-editor";
import SettingsEditor from "../../../components/settings-editor";
import MediaManager from "../../../components/media-manager";

export default function WorkflowPreview(){
  if(!designPreviewEnabled())notFound();
  return <div className="workspace"><main className="workspace-main workspace-body"><h1>Yeni yönetim akışları</h1><div className="preview-notice">Yerel tasarım ve akış önizlemesi. Veriler sentetiktir, yönetici oturumu açılmaz. Gerçek kaydetme/yükleme API'leri kimlik doğrulama olmadan işlemi reddeder.</div>
    <p><a href="/tasarim">Tasarım paneline dön</a> · <a href="/tasarim/kimlik">Giriş ve davet önizlemesi</a> · <a href="/tasarim/kayitlar">Kayıt arama ve sayfalama</a></p><div className="editor-columns"><DocumentEditor records={[]} categories={defaultDocumentCategories} canWrite={true} canReview={true}/><OrganisationManager provinces={[{code:"34",name:"İstanbul — sentetik akış denemesi",active:null,version:1,office:emptyOffice,districts:[{slug:"sentetik-ornek",name:"Sentetik örnek — gerçek ilçe değildir",active:false,version:1,office:emptyOffice}],canSave:true},{code:"35",name:"İzmir — sentetik akış denemesi",active:null,version:1,office:emptyOffice,districts:[],canSave:true}]}/><ContentEditor scope="central" records={[]} canWrite={true} canPublish={true}/><SettingsEditor scope="central" initial={{pages:[],documentCategories:defaultDocumentCategories}} initialVersion={0} canSave={true}/></div>
    <p>Görsel silme denemesi aşağıdaki sentetik kayıtla yapılır; gerçek dosya değildir.</p><MediaManager scope="central" canWrite={true} records={[{id:"00000000-0000-4000-8000-000000000004",width:320,height:200,bytes:1024,createdAt:"2026-10-06T10:00:00Z"}]}/>
  </main></div>;
}
