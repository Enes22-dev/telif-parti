import {readWorkspacePdf} from "@cem/db/workspace-store";
import {localPreviewAllowed} from "../../../lib/preview-http";
import {privateWorkspacePdf} from "../../../lib/setup-service";
export async function GET(_:Request,{params}:{params:Promise<{file:string}>}){const {file}=await params;if(!localPreviewAllowed())return privateWorkspacePdf(file);try{return new Response(new Uint8Array(await readWorkspacePdf(file)),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${file}"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox; default-src 'none'"}});}catch{return new Response(null,{status:404});}}
