import {StoryCard,StoryDetail} from "./workspace-content";
import Link from "./site-link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {matchesQuery} from "@cem/core";
import {publicListSchema,publicListHref,publicPageSize} from "@cem/core/public-content";
import {getContent} from "../lib/content";
import {editorialContent,cemNewsEntries,publishedArticles,pressEntries,pressSourceFor,type Article} from "../lib/editorial";
import {Card,PageHeading,EmptyState,SearchForm} from "./content-ui";
import {NewsDate} from "./news-media";
import PressSource from "./press-source";
import ManagedBlocks from "./managed-blocks";
import type {Query} from "./pages";

function ArticleCard({article}:{article:Article}){return <Link className="content-card editorial-card" href={`/makaleler/${article.slug}`}>{article.mediaId&&<div className="card-image"><Image unoptimized src={`/medya/${article.mediaId}`} alt="" width={720} height={405}/></div>}<div className="card-copy"><span className="eyebrow">{article.category}</span><h3>{article.title}</h3><p>{article.summary}</p><NewsDate entry={article}/><span className="card-read-more">Devamını oku</span></div></Link>;}
export async function EditorialArchive({name,query}:{name:"makaleler"|"basinda-biz"|"deneme-haber";query:Query}){
 const content=await getContent(),{ui}=content,page=name==="deneme-haber"?{title:"Tüm Deneme Haberleri",intro:"",body:[]}:content.pages[name],data=editorialContent(content.preview),blocks=content.managedBlocks[name];
 if(!page)notFound();
 const parsed=publicListSchema.safeParse({...query,scope:"central"}),valid=parsed.success&&Object.keys(query).every(k=>["q","after"].includes(k));
 const q=parsed.success?parsed.data.q:"",all=name==="deneme-haber"?cemNewsEntries(content.entries,data.articles):name==="makaleler"?publishedArticles(data.articles):pressEntries(data.press,content.entries,data.articles).map(row=>row.entry);
 const stories=(content.workspace?.stories??[]).filter(s=>name==="deneme-haber"?s.kind!=="faaliyet":name==="makaleler"?s.kind==="makale":s.press);
 const combined=[...all,...stories].sort((a,b)=>Date.parse("date" in b?b.date:b.publishedAt)-Date.parse("date" in a?a.date:a.publishedAt));
 const rows=combined.filter(e=>matchesQuery([e.title,e.summary,...("blocks" in e?e.blocks.map(b=>b.text):e.body)].join(" "),q)).map((entry,index)=>({entry,id:`00000000-0000-4000-8000-${String(index+1).padStart(12,"0")}`}));
 const cursor=parsed.success&&parsed.data.after?rows.findIndex(row=>row.id===parsed.data.after):-1,invalid=!valid||(parsed.success&&!!parsed.data.after&&cursor<0),start=cursor+1,visible=rows.slice(start,start+publicPageSize),next=rows.length>start+publicPageSize?visible.at(-1)?.id:null;
 return <div className="page-content"><PageHeading {...page}/>{blocks&&<ManagedBlocks blocks={blocks}/>}<SearchForm content={content} q={q}/>{invalid?<p role="alert">{ui.archiveInvalid}</p>:visible.length?<div className="cards-grid">{visible.map(({entry})=>"blocks" in entry?<StoryCard key={entry.id} story={entry}/>:entry.kind==="makale"?<ArticleCard key={entry.slug} article={entry}/>:<Card key={`${entry.kind}:${entry.slug}`} entry={entry}/>)}</div>:<EmptyState title={q?ui.noResults:name==="makaleler"?ui.articlesEmpty:name==="deneme-haber"?ui.noEntries:ui.pressEmpty}/>}<nav className="archive-navigation" aria-label={page.title}>{(query.after||invalid)&&<Link href={publicListHref(`/${name}`,q)}>{ui.archiveFirst}</Link>}{next&&!invalid&&<Link href={publicListHref(`/${name}`,q,next)}>{ui.archiveOlder} →</Link>}</nav></div>;
}
export async function ArticleDetail({slug}:{slug:string}){
 const content=await getContent(),managed=content.workspace?.stories.find(s=>s.kind==="makale"&&s.slug===slug);if(managed)return <StoryDetail story={managed}/>;const article=publishedArticles(editorialContent(content.preview).articles).find(a=>a.slug===slug);if(!article)notFound();
 return <article className="page-content detail-page"><Link className="back-link" href="/makaleler">← {content.ui.backList}</Link><PageHeading title={article.title} intro={article.summary} label={article.category}/>{article.mediaId&&<div className="detail-media"><Image unoptimized src={`/medya/${article.mediaId}`} alt="" width={1200} height={700}/></div>}<div className="article-body">{article.body.map((paragraph,index)=><p key={index}>{paragraph}</p>)}<NewsDate entry={article}/><PressSource source={pressSourceFor("makale",slug,content.preview)} label={content.ui.pressSourceLabel}/></div></article>;
}
