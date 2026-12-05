"use client";
import Turnstile from './turnstile';
import {useRef,useState} from "react";
import {provinces} from "@cem/core";
import {geographicDistricts} from "@cem/core/district-directory";
import {contactDraftSchema,formatContactPhone} from "@cem/core/contact";
export default function FooterContact({ui,turnstileKey,nonce}:{ui:Record<string,string>;turnstileKey?:string;nonce?:string}){
 const [province,setProvince]=useState(""),[district,setDistrict]=useState(""),[phone,setPhone]=useState(""),[error,setError]=useState(""),[status,setStatus]=useState("");
 const [checking,setChecking]=useState(false),[submitting,setSubmitting]=useState(false);const emailSequence=useRef(0);
 const [turnstileToken,setTurnstileToken]=useState(''),[turnstileEpoch,setTurnstileEpoch]=useState(0);const form=useRef<HTMLFormElement>(null);
 async function checkEmail(){
 const input=form.current?.querySelector<HTMLInputElement>("#footer-email");if(!input||!contactDraftSchema.shape.email.safeParse(input.value).success)return false;
 const email=input.value.trim(),sequence=++emailSequence.current;setChecking(true);setError("");setStatus("");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
 try{const response=await fetch("/api/contact/email-domain",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({domain:email.split("@")[1].toLowerCase()}),signal:controller.signal,cache:"no-store",credentials:"omit"});const value=await response.json();if(sequence!==emailSequence.current||input.value.trim()!==email)return false;
 if(!response.ok||value.result!=="mail"){setError(value.result==="invalid"?ui.contactEmailDomainInvalid:ui.contactEmailDomainUnavailable);return false;}return true;
 }catch{if(sequence===emailSequence.current)setError(ui.contactEmailDomainUnavailable);return false;}finally{clearTimeout(timer);if(sequence===emailSequence.current)setChecking(false);}
 }
 async function validate(){if(submitting)return;setError("");setStatus("");if(!form.current?.reportValidity())return;const field=(id:string)=>(form.current?.querySelector(`#footer-${id}`) as HTMLInputElement|HTMLTextAreaElement).value;
  const parsed=contactDraftSchema.safeParse({name:field("name"),phone,province,district,email:field("email"),subject:field("subject"),message:field("message")});
  if(!parsed.success){setError(parsed.error.issues[0].message);form.current?.querySelector<HTMLElement>(`#footer-${String(parsed.error.issues[0].path[0])}`)?.focus();return;}
  if(turnstileKey&&!turnstileToken){setError("Güvenlik doğrulamasını tamamlayın.");return;}if(!await checkEmail())return;setSubmitting(true);setChecking(true);try{const r=await fetch("/api/forms/contact",{method:"POST",headers:{"Content-Type":"application/json","X-Cem-Turnstile":turnstileToken},body:JSON.stringify({...parsed.data,consent:!!form.current?.querySelector<HTMLInputElement>("#footer-consent")?.checked,website:""})}),v=await r.json();if(!r.ok)throw Error(v.error??"Mesaj gönderilemedi.");setStatus("Mesajınız iletildi.");form.current?.reset();setPhone("");setProvince("");setDistrict("");}catch(e){setError((e as Error).message);}finally{setChecking(false);setSubmitting(false);setTurnstileToken('');setTurnstileEpoch(v=>v+1);}
 }
 return <section id="footer-contact-heading" className="footer-contact" aria-labelledby="footer-form-title"><div className="footer-contact-card"><h2 id="footer-form-title">{ui.contactFormHeading}</h2><form ref={form} method="post" action="/api/forms/contact" className="footer-contact-form" onSubmit={e=>{e.preventDefault();validate();}}>
 <label htmlFor="footer-name">{ui.contactFullName}<input disabled={submitting} id="footer-name" autoComplete="name" required minLength={2} maxLength={120}/></label>
 <label htmlFor="footer-phone">{ui.contactPhone}<input id="footer-phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="05XX XXX XX XX" required maxLength={14} pattern="0[0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2}" value={phone} onChange={e=>{let next=formatContactPhone(e.target.value);const deleting=(e.nativeEvent as InputEvent).inputType?.startsWith("delete");if(!deleting&&[4,7,9].includes(next.replace(/[^0-9]/g,"").length))next+=" ";if(next&&!next.startsWith("0")){setError(ui.contactPhoneStart);return;}setPhone(next);setError("");setStatus("");}}/></label>
 <label htmlFor="footer-province">{ui.contactProvince}<select disabled={submitting} id="footer-province" required value={province} onChange={e=>{setProvince(e.target.value);setDistrict("");setStatus("");}}><option value="">{ui.contactSelectProvince}</option>{[...provinces].sort((a,b)=>a.name.localeCompare(b.name,"tr")).map(p=><option value={p.code} key={p.code}>{p.name}</option>)}</select></label>
 <label htmlFor="footer-district">{ui.contactDistrict}<select id="footer-district" required disabled={submitting||!province} value={district} onChange={e=>setDistrict(e.target.value)}><option value="">{ui.contactSelectDistrict}</option>{[...geographicDistricts(province)].sort((a,b)=>a.name.localeCompare(b.name,"tr")).map(d=><option value={d.slug} key={d.slug}>{d.name}</option>)}</select></label>
 <label htmlFor="footer-email">{ui.contactEmail}<input id="footer-email" type="email" inputMode="email" autoComplete="email" required maxLength={254} onBlur={()=>{void checkEmail();}} onChange={()=>{emailSequence.current++;setChecking(false);setError("");setStatus("");}}/></label>
 <label htmlFor="footer-subject">{ui.contactSubject}<input id="footer-subject" required minLength={2} maxLength={160}/></label>
 <label className="contact-message" htmlFor="footer-message">{ui.contactMessage}<textarea disabled={submitting} id="footer-message" required minLength={10} maxLength={5000} rows={4}/></label>
 <label className="application-consent contact-message"><input id="footer-consent" type="checkbox" required/><span><a href="/documents/deneme-parti-kvkk.pdf" title="KVKK aydınlatma metnini aç" target="_blank" rel="noopener noreferrer">KVKK aydınlatma metnini</a> okudum; iletişim talebim kapsamında bilgilerimin işlenmesini kabul ediyorum.</span></label><div className="contact-actions"><button type="button" className="button red" onClick={()=>{void validate();}} disabled={submitting} aria-busy={checking||submitting}>{ui.contactSend}<span aria-hidden="true">↗</span></button><p className="contact-feedback" role="status">{checking?ui.contactEmailChecking:status}</p></div>{error&&<p className="contact-error" role="alert">{error}</p>}
 <Turnstile key={turnstileEpoch} siteKey={turnstileKey} nonce={nonce} action="contact" onToken={setTurnstileToken}/></form></div></section>;
}
