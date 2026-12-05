"use client";
import PanelIcon from "./panel-icon";
import { useState } from "react";
import { z } from "zod";
import { requestAdminJson,adminRequestMessage } from "../lib/admin-request";
const loggedOutSchema=z.object({authenticated:z.literal(false)}).strict();
export default function LogoutButton(){const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);return <><button disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);setMessage("");try{loggedOutSchema.parse(await requestAdminJson("/api/auth/logout",{}));window.location.assign("/");}catch(error){setMessage(adminRequestMessage(error,"Çıkış tamamlanamadı. Oturum durumunu kontrol edip yeniden deneyin."));}finally{setBusy(false);}}}><PanelIcon name="edit"/>Çıkış yap</button><p role="status">{message}</p></>;}
