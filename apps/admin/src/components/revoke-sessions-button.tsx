"use client";
import { useState } from "react";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage } from "../lib/admin-request";
const loggedOutSchema=z.object({authenticated:z.literal(false)}).strict();
export default function RevokeSessionsButton(){const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);return <><button type="button" className="button red" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);setMessage("");try{loggedOutSchema.parse(await requestAdminJson("/api/auth/logout-all",{}));window.location.assign("/");}catch(error){setMessage(adminRequestMessage(error,"Oturumlar kapatılamadı. Oturum durumunu kontrol edip yeniden deneyin."));}finally{setBusy(false);}}}>Tüm cihazlardaki oturumları kapat</button><p role="status">{message}</p></>;}
