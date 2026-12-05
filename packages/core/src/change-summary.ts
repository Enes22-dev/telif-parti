// Human-readable Turkish summaries of panel changes for the publication/rollback screen.
// Pure functions: they only describe differences and never decide authorization.
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const arr=(v:unknown):Obj[]=>Array.isArray(v)?v.map(obj):[];
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const name=(row:Obj,fallback:string)=>String(row.name||row.title||fallback).slice(0,120);
export const storyKindLabels:Record<string,string>={haber:'Haber',makale:'Makale',gundem:'Gündem',faaliyet:'Faaliyet'};

function listChanges(prev:Obj[],next:Obj[],label:string,out:string[]){
 for(const row of next){const old=prev.find(p=>p.id===row.id);if(!old)out.push(`${label} eklendi: ${name(row,label)}`);else if(!same(old,row)){if(old.active!==row.active&&typeof row.active==='boolean'&&same({...old,active:row.active},row))out.push(`${label} ${row.active?'aktif yapıldı':'pasife alındı'}: ${name(row,label)}`);else out.push(`${label} düzenlendi: ${name(row,label)}`);}}
 for(const old of prev)if(!next.some(r=>r.id===old.id))out.push(`${label} silindi: ${name(old,label)}`);
}

export function describeSettingsChange(prevValue:unknown,nextValue:unknown):string[]{
 const prev=obj(prevValue),next=obj(nextValue),out:string[]=[];
 listChanges(arr(prev.banners),arr(next.banners),'Banner',out);
 const pw=obj(prev.workspace),nw=obj(next.workspace),ph=obj(pw.home),nh=obj(nw.home);
 if(!same(ph.join,nh.join))out.push('Katılım alanı görseli değiştirildi');
 if(['title','lead','joinLabel','volunteerLabel','donationLabel'].some(k=>!same(ph[k],nh[k])))out.push('Katılım alanı yazıları düzenlendi');
 if(!same(ph.slogan,nh.slogan))out.push('Sabit slogan değiştirildi');
 const pages:Record<string,string>={about:'Parti Hakkında yazısı',chair:'Genel Başkan yazısı'};
 for(const [k,label] of Object.entries(pages))if(!same(obj(pw.pages)[k],obj(nw.pages)[k]))out.push(`${label} düzenlendi`);
 const pdfs:Record<string,string>={statute:'Parti Tüzüğü PDF',road:'Parti Programı PDF'};
 for(const [k,label] of Object.entries(pdfs)){const a=obj(pw.pdfs)[k],b=obj(nw.pdfs)[k];if(!same(a,b))out.push(`${label} ${!a?'eklendi':!b?'kaldırıldı':'değiştirildi'}`);}
 listChanges(arr(pw.documents),arr(nw.documents),'Belge',out);
 listChanges(arr(pw.members),arr(nw.members),'MYK üyesi',out);
 const branches:Record<string,string>={women:'Kadın Kolları',youth:'Gençlik Kolları'};
 for(const [k,label] of Object.entries(branches)){const a=obj(obj(pw.branches)[k]),b=obj(obj(nw.branches)[k]);if(a.active!==b.active&&b.active!==undefined)out.push(`${label} ${b.active?'sitede açıldı':'sitede kapatıldı'}`);listChanges(arr(a.members),arr(b.members),label+' üyesi',out);}
 const po=arr(pw.offices),no=arr(nw.offices);for(const row of no){const old=po.find(p=>p.key===row.key);if(!same(old,row))out.push(`Başkanlık ${old?'düzenlendi':'eklendi'}: ${String(row.key)}`);}for(const old of po)if(!no.some(r=>r.key===old.key))out.push(`Başkanlık kaldırıldı: ${String(old.key)}`);
 if(!same(pw.contact,nw.contact))out.push('İletişim adresleri düzenlendi');
 const ps=obj(pw.settings),ns=obj(nw.settings);
 if(!same(ps.donationAccounts,ns.donationAccounts)||!same(prev.donationAccounts,next.donationAccounts))out.push('Bağış hesabı (IBAN) değiştirildi');
 if(!same(ps.seo,ns.seo))out.push('Arama motoru (SEO) ayarları değiştirildi');
 if(ps.documentsEnabled!==ns.documentsEnabled&&ns.documentsEnabled!==undefined)out.push(`Belgeler bölümü sitede ${ns.documentsEnabled?'gösterildi':'gizlendi'}`);
 if(!same(ps.brand,ns.brand))out.push('Site adı değiştirildi');
 if(!same(ps.social,ns.social))out.push('Sosyal hesap bağlantıları değiştirildi');
 const known=new Set(['banners','workspace','donationAccounts']),knownWs=new Set(['home','pages','pdfs','members','branches','offices','contact','settings','stories','documents']);
 if(Object.keys({...prev,...next}).some(k=>!known.has(k)&&!same(prev[k],next[k]))||Object.keys({...pw,...nw}).some(k=>!knownWs.has(k)&&!same(pw[k],nw[k])))out.push('Diğer site ayarları değiştirildi');
 return out.length?out:['İçerik değişikliği yok'];
}

export function describeStoryChange(prevValue:unknown,nextValue:unknown,{deleted=false}:{deleted?:boolean}={}):string[]{
 const prev=prevValue?obj(prevValue):null,next=nextValue?obj(nextValue):null,story=next??prev??{},kind=storyKindLabels[String(story.kind)]??'İçerik',title=String(story.title||'Başlıksız').slice(0,160);
 if(deleted||!next)return [`${kind} silindi: ${title}`];
 if(!prev)return [`${kind} eklendi${next.published?' ve yayınlandı':''}: ${title}`];
 if(prev.published!==next.published&&same({...prev,published:next.published},next))return [`${kind} ${next.published?'yayınlandı':'yayından kaldırıldı'}: ${title}`];
 return [`${kind} düzenlendi${prev.published!==next.published?(next.published?' ve yayınlandı':' ve yayından kaldırıldı'):''}: ${title}`];
}
