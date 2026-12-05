import {readFileSync,writeFileSync,lstatSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {z} from "zod";
import {provinces} from "@cem/core";
const point=z.tuple([z.number().finite().min(25).max(46),z.number().finite().min(35).max(43)]);
const ring=z.array(point).min(4).max(10000).refine(r=>r[0][0]===r.at(-1)![0]&&r[0][1]===r.at(-1)![1]);
const polygon=z.array(ring).min(1).max(200);
const geometry=z.discriminatedUnion("type",[z.object({type:z.literal("Polygon"),coordinates:polygon}).strict(),z.object({type:z.literal("MultiPolygon"),coordinates:z.array(polygon).min(1).max(200)}).strict()]);
const sourceSchema=z.object({type:z.literal("FeatureCollection"),features:z.array(z.object({type:z.literal("Feature"),properties:z.object({iso_3166_2:z.string().regex(/^TR-[0-9]{2}$/),adm0_a3:z.literal("TUR")}).strict(),geometry}).strict()).length(81)}).strict();
type Point=[number,number];
function projected([x,y]:Point):Point{return [x*Math.PI/180,-Math.log(Math.tan(Math.PI/4+y*Math.PI/360))];}
export function convertProvinceMaps(input:unknown){
 const data=sourceSchema.parse(input),codes=data.features.map(f=>f.properties.iso_3166_2.slice(3)).sort();
 if(new Set(codes).size!==81||codes.join()!==provinces.map(p=>p.code).sort().join())throw Error("Expected exactly81 official province codes");
 let vertices=0;
 const features=data.features.map(f=>({code:f.properties.iso_3166_2.slice(3),rings:(f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates).flatMap(p=>p.map(r=>{vertices+=r.length;return r.map(projected);}))})).sort((a,b)=>a.code.localeCompare(b.code));
 if(vertices>100000)throw Error("Vertex limit");
 function bounds(points:Point[]){return {left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),top:Math.min(...points.map(p=>p[1])),bottom:Math.max(...points.map(p=>p[1]))};}
 function path(rings:Point[][],box:ReturnType<typeof bounds>,height:number){
 const w=box.right-box.left,h=box.bottom-box.top;if(w<=0||h<=0)throw Error("Degenerate geometry");const scale=Math.min(960/w,(height-40)/h),ox=(1000-w*scale)/2,oy=(height-h*scale)/2;
 return rings.map(r=>{const points=r.map(([x,y])=>[Number(((x-box.left)*scale+ox).toFixed(3)),Number(((y-box.top)*scale+oy).toFixed(3))]);const a=points[0],area=points.slice(1).reduce((sum,p,i)=>sum+(points[i][0]-a[0])*(p[1]-a[1])-(p[0]-a[0])*(points[i][1]-a[1]),0);if(Math.abs(area)<1e-8)throw Error("Degenerate ring");return points.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join("")+"Z";}).join("");
 }
 const national=bounds(features.flatMap(f=>f.rings.flat()));
 return {national:{viewBox:"0 0 1000 422",paths:features.map(f=>({code:f.code,d:path(f.rings,national,422)}))},individual:{viewBox:"0 0 1000 700",paths:features.map(f=>({code:f.code,d:path(f.rings,bounds(f.rings.flat()),700)}))}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file="apps/web/src/data/map-sources/natural-earth-turkey.json",stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>2*1024*1024)throw Error("Invalid source");const bytes=readFileSync(file),review=JSON.parse(readFileSync("apps/web/src/data/province-map-provenance.json","utf8"));if(bytes.length>2*1024*1024||createHash("sha256").update(bytes).digest("hex")!==review.normalizedSourceSha256)throw Error("Source hash differs from reviewed data");const result=convertProvinceMaps(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
 const outputs=[["apps/web/src/data/province-paths.json",JSON.stringify(result.national)],["apps/web/src/data/province-outlines.json",JSON.stringify(result.individual)]];for(const [file,text] of outputs){if(existsSync(file)){const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||readFileSync(file,"utf8")!==text)throw Error("Existing map differs; explicit source review required before replacement");}}for(const [file,text] of outputs)if(!existsSync(file))writeFileSync(file,text,{flag:"wx"});console.log(JSON.stringify({provinces:result.individual.paths.length,normalizedSourceSha256:createHash("sha256").update(bytes).digest("hex")}));
}
