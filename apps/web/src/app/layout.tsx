import {headers} from "next/headers";
import {pageSeo,structuredSeo} from "../lib/seo";
import {safeJsonScript} from "@cem/core/security";
import { Shell } from "../components/shell";
import { getContent } from "../lib/content";
import "./globals.css";
import "./brand.css";
import "./political-theme.css";
import "./mobile.css";
import "./workspace.css";
export const dynamic = "force-dynamic";
export async function generateMetadata(){return pageSeo((await headers()).get("x-cem-path")??"/");}
export default async function RootLayout({children}:{children:React.ReactNode}) {
  const nonce=(await headers()).get("x-nonce")??undefined;return <html lang="tr"><body><script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonScript(await structuredSeo((await headers()).get("x-cem-path")??"/"))}}/><Shell content={await getContent()}>{children}</Shell></body></html>;
}
