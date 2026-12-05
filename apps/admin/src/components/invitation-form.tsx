"use client";
import { useEffect,useRef,useState } from "react";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage } from "../lib/admin-request";
const invitationResponse=z.object({enrollmentToken:z.string().regex(/^[A-Za-z0-9_-]{43}$/),requiresTotp:z.literal(true)}).strict();
const beginResponse=z.object({secret:z.string().regex(/^[A-Z2-7]{32,64}$/),uri:z.string().startsWith("otpauth://totp/")}).strict();
const finishResponse=z.object({requiresLogin:z.literal(true)}).strict();
export default function InvitationForm(){
  const loaded=useRef(false),[token,setToken]=useState(""),[enrollment,setEnrollment]=useState(""),[password,setPassword]=useState(""),[otp,setOtp]=useState(""),[secret,setSecret]=useState(""),[stage,setStage]=useState<"password"|"begin"|"otp"|"done">("password"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{if(loaded.current)return;loaded.current=true;const value=window.location.hash.slice(1);history.replaceState(null,"",window.location.pathname);if(/^[A-Za-z0-9_-]{43}$/.test(value))setToken(value);else setMessage("Geçerli davet bağlantısını e-postanızdan açın.");},[]);
  async function submit(event:React.FormEvent){event.preventDefault();if(busy)return;setBusy(true);setMessage("");
    const operation=stage==="password"?"invitation":stage==="begin"?"begin":"finish";
    const body=stage==="password"?{token,password}:stage==="begin"?{token:enrollment}:{token:enrollment,otp};
    try{
      if(stage==="password"&&([...password].length<15||new TextEncoder().encode(password).length>72||password.includes("\0"))){setMessage("Parola en az 15 karakter, en fazla 72 UTF-8 byte olmalıdır.");return;}
      const data=await requestAdminJson(`/api/setup/${operation}`,body);
      if(stage==="password"){const checked=invitationResponse.parse(data);setEnrollment(checked.enrollmentToken);setToken("");setPassword("");setStage("begin");}
      else if(stage==="begin"){setSecret(beginResponse.parse(data).secret);setStage("otp");}
      else{finishResponse.parse(data);setSecret("");setOtp("");setEnrollment("");setStage("done");}
    }catch(error){setMessage(error instanceof z.ZodError?"Beklenmeyen yanıt. Kurulum tamamlanmış sayılmadı.":adminRequestMessage(error,"İşlem tamamlanamadı. Davet süresini ve girdiğiniz bilgileri kontrol edin; servis hazır değilse daha sonra tekrar deneyin."));}finally{setBusy(false);}
  }
  if(stage==="done")return <div className="setup-notice"><strong>Hesap doğrulaması tamamlandı.</strong><p>Yönetici girişinden parolanız ve doğrulama kodunuzla devam edebilirsiniz.</p><a href="/">Yönetici girişine dön</a></div>;
  return <form onSubmit={submit}><fieldset disabled={busy}>
    {stage==="password"?<><label htmlFor="invite-password">Yeni parola (en az 15 karakter)</label><input id="invite-password" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} required minLength={15} maxLength={72}/></>:stage==="begin"?<p>E-postanız doğrulandı. Şimdi doğrulama uygulamanıza hesabınızı ekleyin. Bu ekranı yenilerseniz kuruluma devam etmek için yeni operatör işlemi gerekebilir.</p>:<><p>Doğrulama uygulamasında manuel hesap ekleyin ve aşağıdaki gizli anahtarı kullanın. Anahtarı paylaşmayın.</p><code className="totp-secret">{secret}</code><label htmlFor="invite-otp">6 haneli doğrulama kodu</label><input id="invite-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={event=>setOtp(event.target.value)} required/></>}
    <button disabled={busy||(stage==="password"&&!token)}>{busy?"İşleniyor…":stage==="password"?"E-postayı doğrula ve devam et":stage==="begin"?"2FA kurulumunu başlat":"2FA kurulumunu tamamla"}</button>
  </fieldset><p role="status" aria-live="polite">{message}</p></form>;
}
