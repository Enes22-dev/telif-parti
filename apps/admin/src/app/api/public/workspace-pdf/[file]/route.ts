import {publicWorkspacePdf} from "../../../../../lib/setup-service";
export async function GET(_:Request,{params}:{params:Promise<{file:string}>}){return publicWorkspacePdf((await params).file);}
