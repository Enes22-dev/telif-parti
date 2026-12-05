// Where each library media URL is used, as readable Turkish labels (e.g. "Banner-1", "Banner-1 Mobil").
// Pure: callers pass already-authorized settings and stories. Used for naming and delete guidance.
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const arr=(v:unknown):Obj[]=>Array.isArray(v)?v.map(obj):[];
const kinds:Record<string,string>={haber:'Haber',makale:'Makale',gundem:'Gündem',faaliyet:'Faaliyet'};
export function mediaUsage(settingsValue:unknown,storiesValue:unknown[]=[]):Map<string,string[]>{
 const out=new Map<string,string[]>();const add=(url:unknown,label:string)=>{if(typeof url!=='string'||!url.startsWith('/medya/'))return;const list=out.get(url)??[];if(!list.includes(label))list.push(label);out.set(url,list);};
 const pair=(photo:unknown,label:string)=>{const p=obj(photo);add(p.desktop,label);add(p.mobile,label+' Mobil');};
 const settings=obj(settingsValue),ws=obj(settings.workspace);
 arr(settings.banners).forEach((b,i)=>{add(b.desktop,`Banner-${i+1}`);add(b.mobile,`Banner-${i+1} Mobil`);});
 const home=obj(ws.home);pair(home.join,'Katılım Alanı');pair(home.slogan,'Sabit Slogan');
 const pages=obj(ws.pages);pair(obj(pages.about).photo,'Parti Hakkında Fotoğrafı');pair(obj(pages.chair).photo,'Genel Başkan Fotoğrafı');
 for(const m of arr(ws.members))pair(m.photo,`MYK - ${String(m.name||'Üye')}`);
 const branches=obj(ws.branches);for(const [k,label] of [['women','Kadın Kolları'],['youth','Gençlik Kolları']] as const)for(const m of arr(obj(branches[k]).members))pair(m.photo,`${label} - ${String(m.name||'Üye')}`);
 for(const o of arr(ws.offices))pair(o.photo,`Başkanlık ${String(o.key)} - ${String(o.name||'Başkan')}`);
 for(const s of storiesValue.map(obj)){const name=`${kinds[String(s.kind)]??'İçerik'} - ${String(s.title||'Başlıksız')}`;pair(s.photo,name+' Kapak');for(const b of arr(s.blocks)){pair(b.photo,name+' İçerik');add(b.videoSource,name+' Video');}}
 return out;
}
