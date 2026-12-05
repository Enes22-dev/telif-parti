"use client";
import {useSyncExternalStore} from 'react';
import Link from './site-link';
import type {Workspace} from '@cem/core/workspace';
const subscribe=(onChange:()=>void)=>{const media=window.matchMedia('(max-width:780px)');media.addEventListener('change',onChange);return()=>media.removeEventListener('change',onChange);};
export default function DocumentsGrid({documents,page=1}:{documents:Workspace['documents'];page?:number}){
 const mobile=useSyncExternalStore(subscribe,()=>window.matchMedia('(max-width:780px)').matches,()=>false),size=mobile?8:15,total=Math.max(1,Math.ceil(documents.length/size)),current=Math.min(total,Math.max(1,Number.isSafeInteger(page)?page:1)),visible=documents.slice((current-1)*size,current*size);
 const numbers=[...new Set([1,current-1,current,current+1,total])].filter(n=>n>=1&&n<=total).sort((a,b)=>a-b);
 return <><div className="documents-grid">{visible.map(d=><a key={d.id} className="document-pdf-card" href={d.url} target="_blank" rel="noopener noreferrer" title={`${d.title} — PDF aç`}><svg viewBox="0 0 48 56" width="42" height="48" fill="none" aria-hidden="true"><path d="M8 2h22l12 12v40H8zM30 2v14h12" stroke="currentColor" strokeWidth="2"/><text x="12" y="38" fill="currentColor" fontSize="13" fontWeight="700">PDF</text></svg><span>{d.title}</span><small>PDF’yi aç ↗</small></a>)}</div>{total>1&&<nav className="documents-pagination" aria-label="Belgeler sayfaları">{current>1&&<Link href={`/belgeler?sayfa=${current-1}`} aria-label="Önceki belge sayfası">‹ Önceki</Link>}{numbers.map((n,i)=><span key={n}>{i>0&&n-numbers[i-1]>1&&<span aria-hidden="true">…</span>}<Link href={`/belgeler?sayfa=${n}`} aria-current={n===current?'page':undefined} aria-label={`Belgeler sayfa ${n}`}>{n}</Link></span>)}{current<total&&<Link href={`/belgeler?sayfa=${current+1}`} aria-label="Sonraki belge sayfası">Sonraki ›</Link>}<small>Sayfa {current} / {total}</small></nav>}</>;
}
