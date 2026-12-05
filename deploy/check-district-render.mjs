import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import {spawn} from "node:child_process";
import {pathToFileURL} from "node:url";
import {cpSync,existsSync,lstatSync,mkdirSync,writeFileSync,unlinkSync} from "node:fs";
import {chromium} from "@playwright/test";

const root=process.cwd(),directory=path.join(root,"apps/web/.next/standalone"),app=path.join(directory,"apps/web");
const argumentsList=process.argv.slice(2);
assert.ok(argumentsList.length===0||(argumentsList.length===1&&["--without-visible-attribution","--invalid-utf8"].includes(argumentsList[0])),"Unknown fixture option");
const visibleAttributionRequired=argumentsList[0]!=="--without-visible-attribution",invalidUtf8=argumentsList[0]==="--invalid-utf8";
if(!existsSync(path.join(app,"server.js")))throw new Error("Build web first");
cpSync(path.join(root,"apps/web/.next/static"),path.join(app,".next/static"),{recursive:true});cpSync(path.join(root,"apps/web/public"),path.join(app,"public"),{recursive:true});
const targetDirectory=path.join(app,"src/data/district-maps");mkdirSync(targetDirectory,{recursive:true});
assert.ok(lstatSync(targetDirectory).isDirectory()&&!lstatSync(targetDirectory).isSymbolicLink());
const target=path.join(targetDirectory,"01.json");assert.ok(!existsSync(target),"Approved standalone map must not be overwritten by fixture");
const source={sourceUrl:"https://source.example.invalid/synthetic",licenseUrl:"https://license.example.invalid/synthetic",attribution:"SENTETİK TEST GEOMETRİSİ · GERÇEK SINIR DEĞİLDİR",sourceSha256:"a".repeat(64),sourceDate:"2026-10-01",reviewedAt:"2026-10-06",parentProvinceCodesVerified:true,currentlyApplicable:true,visibleAttributionRequired};
const geometry={provinceCode:"01",viewBox:"0 0 1000 700",source,paths:[
  {slug:"sentetik-aktif",name:"Sentetik Aktif",d:"M20 20L480 20L480 330L20 330L20 20Z"},
  {slug:"sentetik-pasif",name:"Sentetik Pasif",d:"M520 20L980 20L980 330L520 330L520 20Z"},
  {slug:"sentetik-bekleyen",name:"Sentetik Bekleyen",d:"M20 370L480 370L480 680L20 680L20 370Z"},
  {slug:"sentetik-kaldirilmis",name:"Sentetik Kaldırılmış",d:"M520 370L980 370L980 680L520 680L520 370Z"},
]};
const office={president:null,bio:null,email:null,address:null,location:null};
const fixture=http.createServer((request,response)=>{
  assert.equal(request.headers.host,"admin.example.invalid");assert.equal(request.headers.cookie,undefined);assert.equal(request.headers.authorization,undefined);
  let data;
  if(request.url==="/api/public/content")data={entries:[],settings:null};
  else if(request.url==="/api/public/organisation/01")data={provinceCode:"01",active:true,office,districts:[
    {slug:"sentetik-aktif",name:"Sentetik Aktif",active:true,office:{...office,president:"Sentetik Test Başkanı",bio:"Yalnız test kişisi",email:"fixture@example.invalid",address:"Sentetik test bürosu"}},
    {slug:"sentetik-pasif",name:"Sentetik Pasif",active:false,office:{...office,president:"SENTETIK_GIZLI_PASIF"}},
    {slug:"sentetik-bekleyen",name:"Sentetik Bekleyen",active:null,office:{...office,president:"SENTETIK_GIZLI_BEKLEYEN"}},
  ]};
  else if(request.url==="/api/public/province-news/01")data={entries:[]};
  else {response.writeHead(404);response.end();return;}
  response.writeHead(200,{"Content-Type":"application/json"});response.end(JSON.stringify(data));
});
let child,browser,created=false;
function read(port,requestPath){return new Promise((resolve,reject)=>{const req=http.get({hostname:"127.0.0.1",port,path:requestPath,headers:{Host:`public.example.invalid:${port}`},agent:false},res=>{const chunks=[];let size=0;res.on("data",chunk=>{size+=chunk.length;if(size>1024*1024)req.destroy(new Error("Fixture body limit"));else chunks.push(chunk);});res.on("end",()=>resolve({status:res.statusCode,body:Buffer.concat(chunks).toString()}));res.on("error",reject);});req.setTimeout(5000,()=>req.destroy(new Error("Fixture timeout")));req.on("error",reject);});}
try{
  const text=JSON.stringify(geometry),parts=text.split(source.attribution);
  assert.equal(parts.length,2);
  writeFileSync(target,invalidUtf8?Buffer.concat([Buffer.from(parts[0]),Buffer.from([0xc3,0x28]),Buffer.from(parts[1])]):text,{flag:"wx"});created=true;
  await new Promise(resolve=>fixture.listen(0,"127.0.0.1",resolve));const fixturePort=fixture.address().port;
  const reservation=http.createServer();await new Promise(resolve=>reservation.listen(0,"127.0.0.1",resolve));const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
  child=spawn(process.execPath,["--import",pathToFileURL(path.join(root,"tests/internal-admin-preload.mjs")).href,path.join(app,"server.js")],{cwd:directory,env:{...process.env,NODE_ENV:"production",HOSTNAME:"127.0.0.1",PORT:String(port),CEM_HTTP_FIXTURE_PORT:String(fixturePort),CEM_CONTENT_MODE:"live",CEM_CONTENT_ENDPOINT:"http://admin:3001/api/public/content",CEM_PUBLIC_ORIGIN:`https://public.example.invalid:${port}`,CEM_ADMIN_ORIGIN:"https://admin.example.invalid",CEM_ADMIN_AUTH_ENABLED:"false",NEXT_TELEMETRY_DISABLED:"1"},stdio:"ignore",windowsHide:true});
  let ready=false;for(let attempt=0;attempt<100;attempt++){try{if((await read(port,"/teskilatlar/adana")).status===200){ready=true;break;}}catch{}if(child.exitCode!==null)throw new Error("Fixture exited");await new Promise(resolve=>setTimeout(resolve,100));}assert.ok(ready);
  const rootPage=await read(port,"/teskilatlar/adana");assert.equal(rootPage.body.includes("SENTETİK TEST GEOMETRİSİ"),!invalidUtf8);assert.ok(!rootPage.body.includes("SENTETIK_GIZLI"));
  for(const slug of ["sentetik-pasif","sentetik-bekleyen","sentetik-kaldirilmis"])assert.equal((await read(port,"/teskilatlar/adana/"+slug)).status,404);
  assert.equal((await read(port,"/teskilatlar/istanbul/besiktas")).status,404,"Preview-only district must not exist in live mode without published organisation");
  if(invalidUtf8){
    assert.ok(!rootPage.body.includes('class="province-map district-map"'));
    const detail=await read(port,"/teskilatlar/adana/sentetik-aktif");assert.equal(detail.status,200);assert.ok(detail.body.includes("Sentetik Test Başkanı"));
    console.log("Compiled district invalid-UTF8 fixture passed: malformed geometry withheld, published detail preserved, private district details still404. Synthetic data only.");
  }else{
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--host-resolver-rules=MAP public.example.invalid 127.0.0.1","--no-proxy-server"]});
  const context=await browser.newContext(),page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(`http://public.example.invalid:${port}/teskilatlar/adana`);
  await page.waitForSelector(".district-map svg a");
  assert.equal(await page.locator(".district-map .map-attribution").count(),visibleAttributionRequired?1:0);
  assert.equal(await page.locator('.district-map a[href="https://source.example.invalid/synthetic"]').count(),visibleAttributionRequired?1:0);
  assert.equal(await page.locator(".district-map path").count(),4);assert.equal(await page.locator(".district-map svg a").count(),1);
  assert.equal(await page.locator('.district-map svg [data-status="unknown"]').count(),3);
  const link=page.locator(".district-map svg a");await link.focus();await page.waitForFunction(()=>document.querySelector(".district-map .map-selection")?.textContent?.includes("Sentetik Aktif"));
  await page.keyboard.press("Enter");await page.waitForURL("**/teskilatlar/adana/sentetik-aktif");
  assert.ok((await page.locator("main").innerText()).includes("Sentetik Test Başkanı"));assert.equal(await page.locator('main a[href="mailto:fixture@example.invalid"]').count(),1);
  assert.equal(await page.locator("main .content-card").count(),0);assert.ok(!(await page.locator("main").innerText()).includes("Telefon"));assert.equal(await page.locator(".social-feature").count(),1);
  await page.setViewportSize({width:390,height:844});await page.goto(`http://public.example.invalid:${port}/teskilatlar/adana`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));assert.deepEqual(errors,[]);
  console.log("Compiled district fixture passed: active keyboard/detail/mailto/social route; passive/unknown/removed detail404 and no private office leak; mobile no overflow. Synthetic geometry only, no real boundary dataset or DB/services.");
  }
}finally{if(browser)await browser.close();if(child)child.kill();fixture.closeAllConnections();if(fixture.listening)await new Promise(resolve=>fixture.close(resolve));if(created)unlinkSync(target);}


