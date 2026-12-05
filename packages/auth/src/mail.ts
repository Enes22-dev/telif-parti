import nodemailer from "nodemailer";
import { z } from "zod";
export function smtpAcceptedRecipient(result:unknown,email:string):boolean{
  if(!result||typeof result!=="object"||!("accepted" in result)||!Array.isArray(result.accepted)||result.accepted.length!==1)return false;
  if("rejected" in result&&Array.isArray(result.rejected)&&result.rejected.length)return false;
  const recipient=result.accepted[0],address=typeof recipient==="string"?recipient:recipient&&typeof recipient==="object"&&"address" in recipient?recipient.address:null;
  return typeof address==="string"&&address.toLowerCase()===email.toLowerCase();
}

// No development fallback, console delivery or plaintext SMTP.
export function createMailer(config:{host:string;port:number;user:string;password:string;from:string}) {
  const checked=z.object({host:z.string().regex(/^[a-zA-Z0-9.-]{1,253}$/),port:z.literal(465),user:z.string().min(1).max(254),password:z.string().min(1),from:z.string().email().max(254)}).strict().parse(config);
  const transport=nodemailer.createTransport({host:checked.host,port:465,secure:true,auth:{user:checked.user,pass:checked.password},tls:{minVersion:"TLSv1.2",rejectUnauthorized:true},connectionTimeout:10000,socketTimeout:10000,logger:false,debug:false});
  return {async sendSecurity(to:string,kind:string,text:string){const email=z.email().max(254).parse(to);if(!["Yeni cihazdan giriş","Başarısız giriş uyarısı","Kritik yönetim değişikliği","Bütünlük uyarısı"].includes(kind)||text.length>4000)throw Error("Invalid security notice");const result=await transport.sendMail({from:checked.from,to:email,subject:"DENEME Güvenlik: "+kind,text});if(!smtpAcceptedRecipient(result,email))throw Error("Security recipient rejected");},async sendForm(to:string,subject:string,text:string,replyTo?:string,reference?:string){const recipient=z.email().max(254).parse(to);if(!["Yeni üyelik başvurusu","Yeni gönüllülük başvurusu","Yeni iletişim mesajı"].includes(subject)||text.length>12000)throw Error("Invalid form message");if(reference&&!/^[a-z0-9-]{1,80}$/.test(reference))throw Error("Invalid mail reference");const result=await transport.sendMail({from:checked.from,to:recipient,subject,text,...(reference?{messageId:`<cem-${reference}@${checked.from.split("@")[1]}>`}:{}),...(replyTo?{replyTo:z.email().max(254).parse(replyTo)}:{})});if(!smtpAcceptedRecipient(result,recipient))throw Error("Recipient not accepted");},async sendVerification(to:string,token:string,adminOrigin:string) {
    const email=z.string().email().max(254).parse(to);
    if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error("Invalid verification token");
    const origin=new URL(adminOrigin);if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw new Error("HTTPS admin origin required");
    // Fragment avoids sending token to the initial page URL/log/referrer. Future form posts it.
    const link=new URL("/davet",origin);link.hash=token;
    const result=await transport.sendMail({from:checked.from,to:email,subject:"(Telif)-Parti yönetici daveti",text:`Yönetici davetinizi doğrulamak için bu bağlantıyı kullanın. Bağlantıyı paylaşmayın.\n${link.href}\nBu işlem size ait değilse e-postayı dikkate almayın.`});
    if(!smtpAcceptedRecipient(result,email))throw new Error("Invitation recipient was not accepted");
  },close(){transport.close();}};
}
