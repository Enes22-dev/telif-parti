import { notFound } from "next/navigation";
import { designPreviewEnabled } from "../../../lib/design-preview";
import LoginForm from "../../../components/login-form";
import InvitationForm from "../../../components/invitation-form";
import LogoutButton from "../../../components/logout-button";
export default function IdentityPreview(){
  if(!designPreviewEnabled())notFound();
  return <div className="workspace"><main className="workspace-main workspace-body"><h1>Giriş ve davet önizlemesi</h1><div className="preview-notice">Yalnız yerel tasarım denemesi. Gerçek yönetici oturumu açılmaz; servisler kurulmadan API işlemleri kapalıdır. Gerçek parola veya 2FA anahtarınızı bu önizleme için kullanmayın.</div><p><a href="/tasarim/akislar">Yönetim akışlarına dön</a></p><div className="editor-columns"><section className="editor-card"><h2>Yönetici girişi</h2><LoginForm/><LogoutButton/></section><section className="editor-card"><h2>Davet ve zorunlu 2FA</h2><InvitationForm/></section></div></main></div>;
}
