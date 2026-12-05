"use client";
import { useState } from "react";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage } from "../lib/admin-request";
const authenticatedSchema=z.object({authenticated:z.literal(true)}).strict();
export default function LoginForm(){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  return <form onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);setMessage("");const form=event.currentTarget,data=new FormData(form);
    try{authenticatedSchema.parse(await requestAdminJson("/api/auth/login",{email:data.get("email"),password:data.get("password"),otp:data.get("otp")}));form.reset();window.location.assign("/yonetim");}catch(error){setMessage(adminRequestMessage(error,"Giriş tamamlanamadı. Bilgilerinizi ve servis durumunu kontrol edin."));}finally{setBusy(false);}}}>
    <fieldset disabled={busy}><label htmlFor="email">E-posta</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={254}/><label htmlFor="password">Parola</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={72}/><label htmlFor="otp">Doğrulama kodu</label><input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6}/><button disabled={busy}>{busy?"Kontrol ediliyor…":"Güvenli giriş"}</button></fieldset><p role="status">{message}</p>
  </form>;
}
