import {getContent} from "@/lib/content";
import DonationAccounts from "@/components/donation-accounts";
import {PageHeading} from "@/components/content-ui";
import ManagedBlocks from "@/components/managed-blocks";
export const metadata={title:"Bağış | (Telif)-Parti"};
export default async function Page(){const content=await getContent(),page=content.pages.bagis,blocks=content.managedBlocks.bagis;return <div className="page-content donation-page"><PageHeading title={page.title} intro={page.intro}/><DonationAccounts accounts={content.donationAccounts}/>{blocks?<section className="donation-information"><ManagedBlocks blocks={blocks}/></section>:page.body.length>0&&<section className="donation-information donation-legal" aria-labelledby="donation-legal-title"><h2 id="donation-legal-title">{page.body[0]}</h2><p>{page.body[1]}</p><p className="donation-legal-limit">{page.body[2]}</p><h3>{page.body[3]}</h3></section>}</div>;}
