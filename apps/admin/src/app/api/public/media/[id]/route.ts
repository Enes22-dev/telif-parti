import { publicMedia } from "../../../../../lib/setup-service";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){return publicMedia((await params).id);}
