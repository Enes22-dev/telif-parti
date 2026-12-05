import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {cpSync,existsSync} from 'node:fs';
import sharp from 'sharp';
const root=process.cwd(),directory=path.join(root,'apps/web/.next/standalone'),appDirectory=path.join(directory,'apps/web');
if(!existsSync(path.join(appDirectory,'server.js')))throw new Error('Build web first');
cpSync(path.join(root,'apps/web/.next/static'),path.join(appDirectory,'.next/static'),{recursive:true});cpSync(path.join(root,'apps/web/public'),path.join(appDirectory,'public'),{recursive:true});
const id='00000000-0000-4000-8000-000000000001',image=await sharp({create:{width:2,height:2,channels:3,background:'#dddddd'}}).webp().toBuffer();
const title='Sentetik taşıma testi haberi',entry={slug:'sentetik-tasima-testi',title,summary:'Yalnız HTTP fixture testi.',body:['Sentetik metin; resmî yayın değildir.'],kind:'haber',category:'Test',published:true,publishedAt:'2020-01-01T00:00:00Z',image:'square',mediaId:id};
const fixtureSettings={pages:[{key:'arama',title:'Sentetik panel arama başlığı',intro:'Sentetik panel arama girişi',blocks:[{id:'search-help',type:'paragraph',text:'<script>sentetik()</script> Panel arama yardımı.'}]},{key:'parti-hakkinda',title:'Sentetik hakkında',intro:'Sentetik giriş',blocks:[{id:'hidden-synthetic-id',type:'paragraph',text:'Sentetik gövde keşif ifadesi'}]}],documentCategories:[{id:'genel',label:'Genel'}]};
const archive=Array.from({length:130},(_,index)=>({id:`00000000-0000-4000-8000-${String(index+1000).padStart(12,'0')}`,entry:{...entry,mediaId:null,slug:`sentetik-arsiv-${130-index}`,title:`Sentetik arsiv ${String(130-index).padStart(3,'0')}`}}));
const seen=new Set(),fixture=http.createServer((request,response)=>{
 assert.equal(request.headers.cookie,undefined);assert.equal(request.headers.authorization,undefined);assert.equal(request.headers['x-cem-proxy-key'],undefined);
 if(request.headers.host!=='admin.example.invalid'){response.writeHead(421);response.end();return;}
 seen.add(request.url);response.setHeader('x-content-type-options','nosniff');
 if(request.url==='/api/public/media/'+id){response.writeHead(200,{'content-type':'image/webp'});response.end(image);return;}
 const url=new URL(request.url,'http://admin:3001');
 if(url.pathname==='/api/public/entry'){
  const found=url.searchParams.get('slug')===entry.slug?entry:archive.find(row=>row.entry.slug===url.searchParams.get('slug'))?.entry;
  if(!found){response.writeHead(404);response.end();return;}response.writeHead(200,{'content-type':'application/json'});response.end(JSON.stringify({entry:found}));return;
 }
 if(url.pathname==='/api/public/entries'){
  if(url.searchParams.get('q')==='kesinti'){response.writeHead(503);response.end('{}');return;}
  const rows=archive.filter(row=>(!url.searchParams.get('kind')||url.searchParams.get('kind')===row.entry.kind)&&(!url.searchParams.get('q')||row.entry.title.includes(url.searchParams.get('q'))));
  const after=url.searchParams.get('after'),cursor=after?rows.findIndex(row=>row.id===after):-1;
  if(after&&cursor<0){response.writeHead(409);response.end('{}');return;}
  const start=cursor+1,visible=rows.slice(start,start+24);response.writeHead(200,{'content-type':'application/json'});response.end(JSON.stringify({entries:visible.map(row=>row.entry),nextCursor:start+24<rows.length?visible.at(-1).id:null}));return;
 }
 let data;if(request.url==='/api/public/content')data={entries:[entry],settings:fixtureSettings};else if(request.url==='/api/public/provinces')data=[{code:'01',active:true,siteReady:true},{code:'02',active:true,siteReady:false},{code:'03',active:false,siteReady:false},{code:'04',active:null,siteReady:false}];else if(request.url?.startsWith('/api/public/organisation-search?'))data=[{provinceCode:'01',districtSlug:null,name:'Adana',president:'Sentetik HTTP test kişisi'}];else if(request.url==='/api/public/organisation/01')data={provinceCode:'01',active:true,office:{president:'Sentetik HTTP test kişisi',bio:'Yalnız test.',email:null,address:null,location:null},districts:[]};else if(request.url==='/api/public/province-news/01')data={entries:[entry]};else{response.writeHead(404);response.end();return;}
 response.writeHead(200,{'content-type':'application/json'});response.end(JSON.stringify(data));
});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));const fixturePort=fixture.address().port;
const reservation=http.createServer();await new Promise(resolve=>reservation.listen(0,'127.0.0.1',resolve));const webPort=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const child=spawn(process.execPath,['--import',pathToFileURL(path.join(root,'tests/internal-admin-preload.mjs')).href,path.join(appDirectory,'server.js')],{cwd:directory,env:{...process.env,NODE_ENV:'production',HOSTNAME:'127.0.0.1',PORT:String(webPort),CEM_HTTP_FIXTURE_PORT:String(fixturePort),CEM_CONTENT_MODE:'live',CEM_CONTENT_ENDPOINT:'http://admin:3001/api/public/content',CEM_PUBLIC_ORIGIN:'https://public.example.invalid',CEM_ADMIN_ORIGIN:'https://admin.example.invalid',CEM_ADMIN_AUTH_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'},stdio:'ignore',windowsHide:true});
function read(requestPath){return new Promise((resolve,reject)=>{const req=http.get({hostname:'127.0.0.1',port:webPort,path:requestPath,headers:{Host:'public.example.invalid'},agent:false},res=>{const chunks=[];let bytes=0;res.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024)req.destroy(new Error('Fixture response too large'));else chunks.push(chunk);});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);});req.setTimeout(5000,()=>req.destroy(new Error('Fixture request timeout')));req.on('error',reject);});}
try{
 let ready=false;for(let attempt=0;attempt<100;attempt++){try{const response=await read('/');if(response.status===200){assert.ok(response.body.toString().includes(title));ready=true;break;}}catch{}if(child.exitCode!==null)throw new Error('Standalone fixture exited');await new Promise(resolve=>setTimeout(resolve,100));}assert.ok(ready,'Rendered live content unavailable');
 const news=await read('/haberler/'+entry.slug);assert.equal(news.status,200);assert.ok(news.body.toString().includes(title));
 const organisation=await read('/teskilatlar/adana');assert.equal(organisation.status,200);assert.ok(organisation.body.toString().includes('Sentetik HTTP test kişisi'));
 const search=await read('/arama?q=Adana');assert.equal(search.status,200);assert.ok(search.body.toString().includes('Sentetik HTTP test kişisi'));assert.ok(search.body.toString().includes('Sentetik panel arama başlığı'));assert.ok(search.body.toString().includes('&lt;script&gt;sentetik()&lt;/script&gt;'));assert.ok(!search.body.toString().includes('<script>sentetik()</script>'));
 const mapResponse=await read('/teskilatlar');assert.equal(mapResponse.status,200);const mapHtml=mapResponse.body.toString();
 const bodySearch=await read('/arama?q='+encodeURIComponent('gövde keşif'));assert.equal(bodySearch.status,200);assert.match(bodySearch.body.toString(),/class="search-results"[\s\S]*href="\/parti-hakkinda"/);
 const hiddenSearch=await read('/arama?q=hidden-synthetic-id');assert.ok(!hiddenSearch.body.toString().includes('href="/parti-hakkinda"><small>'));
 const svg=mapHtml.match(/<svg[^>]*aria-label="İl Başkanlıkları Haritası"[^>]*>([\s\S]*?)<\/svg>/)?.[1];assert.ok(svg,'Province SVG rendered');assert.equal((svg.match(/<path /g)??[]).length,81);
 assert.match(svg,/<a[^>]*href="https:\/\/adana\.denemeparti\.org\.tr"[^>]*data-code="01"[^>]*data-status="active"/);
 assert.match(svg,/<g[^>]*data-code="02"[^>]*data-status="active"/);assert.match(svg,/<g[^>]*data-code="03"[^>]*data-status="inactive"/);assert.match(svg,/<g[^>]*data-code="04"[^>]*data-status="unknown"/);
 assert.equal((svg.match(/<a /g)??[]).length,1);assert.ok(!mapHtml.includes('href="https://adiyaman.denemeparti.example"'));assert.ok(!mapHtml.includes('href="/teskilatlar/'));
 const filteredMap=await read('/teskilatlar?q=adana');assert.equal(filteredMap.status,200);assert.equal((filteredMap.body.toString().match(/data-filtered="true"/g)??[]).length,80);
 const media=await read('/medya/'+id);assert.equal(media.status,200);assert.equal(media.headers['content-type'],'image/webp');assert.deepEqual(media.body,image);
 const old=await read('/haberler/sentetik-arsiv-1');assert.equal(old.status,200);assert.ok(old.body.toString().includes('Sentetik arsiv 001'));
 for(const initial of ['/haberler','/arama?q=arsiv']){
  let requestPath=initial,pages=0,oldest=false;const cursors=new Set();
  while(requestPath){const response=await read(requestPath);assert.equal(response.status,200);const html=response.body.toString();oldest ||= html.includes('Sentetik arsiv 001');pages++;assert.ok(pages<=6);
   const next=html.match(/href="([^"<>]*[?&](?:amp;)?after=[0-9a-f-]{36})"/i);if(next){requestPath=next[1].replaceAll('&amp;','&');assert.ok(!cursors.has(requestPath));cursors.add(requestPath);}else requestPath=null;
  }assert.equal(pages,6);assert.ok(oldest);
 }
 const invalid=await read('/haberler?after=00000000-0000-4000-8000-000000000999');assert.ok(invalid.body.toString().includes('başlangıç kaydı geçersiz'));
 const outage=await read('/arama?q=kesinti');assert.ok(outage.body.toString().includes('İçerikler şu anda alınamıyor'));
 for(const expected of ['/api/public/content','/api/public/organisation/01','/api/public/province-news/01','/api/public/media/'+id])assert.ok(seen.has(expected));assert.ok([...seen].some(value=>value.startsWith('/api/public/organisation-search?')));
 console.log('Compiled live-mode web rendered synthetic content/detail/province/search and exact WebP; 130 archived items reached in six list/search pages, old detail bypassed summary feed, invalid cursor/outage stayed explicit;81 map paths matched active/inactive/unknown states with only one ready external link. Isolated HTTP fixture only; no DB, Redis, SMTP, DNS, TLS or deployment.');
}finally{child.kill();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve));}

