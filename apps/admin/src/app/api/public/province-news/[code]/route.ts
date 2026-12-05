import { publicProvinceNews } from "../../../../../lib/setup-service";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{code:string}>}){return publicProvinceNews((await params).code);}
