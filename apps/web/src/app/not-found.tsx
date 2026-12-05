import Link from "../components/site-link";
import { getContent } from "../lib/content";
export default async function NotFound() { const {ui}=await getContent();return <section className="not-found"><div className="four-oh-four" aria-hidden="true">404</div><h1>{ui.notFoundTitle}</h1><p>{ui.notFoundText}</p><div className="button-row"><Link className="button red" href="/">{ui.goHome} →</Link><Link className="button outline" href="/arama">{ui.doSearch} →</Link></div></section>; }
