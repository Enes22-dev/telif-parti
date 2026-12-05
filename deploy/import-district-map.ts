import { createHash, randomBytes } from "node:crypto";
import { constants, lstatSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, linkSync, unlinkSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { districtSlug } from "@cem/core/organisation";
import { districtMapSchema, districtSourceSchema, type DistrictMap } from "@cem/core/district-map";

const point = z.tuple([z.number().finite().min(25).max(46), z.number().finite().min(35).max(43)]);
const ring = z.array(point).min(4).max(10000).refine(value => {
  const first=value[0],last=value.at(-1)!;
  if(first[0]!==last[0]||first[1]!==last[1])return false;
  const area=value.slice(1).reduce((sum,current,index)=>sum+(value[index][0]-first[0])*(current[1]-first[1])-(current[0]-first[0])*(value[index][1]-first[1]),0);
  return Number.isFinite(area)&&Math.abs(area)>1e-16;
});
const polygon = z.array(ring).min(1).max(200);
const geometry = z.discriminatedUnion("type", [z.object({type:z.literal("Polygon"),coordinates:polygon}).strict(), z.object({type:z.literal("MultiPolygon"),coordinates:z.array(polygon).min(1).max(200)}).strict()]);
const collection = z.object({type:z.literal("FeatureCollection"),features:z.array(z.object({
  type:z.literal("Feature"),properties:z.object({provinceCode:districtMapSchema.shape.provinceCode,name:z.string().trim().min(2).max(100)}).strict(),geometry,
}).strict()).min(1).max(1200)}).strict();
function project(point:[number,number]) { const radians=point[1]*Math.PI/180;return [point[0]*Math.PI/180,-Math.log(Math.tan(Math.PI/4+radians/2))] as const; }

// Input must be explicitly normalized to provinceCode/name after source/license/currentness review.
// No network, SQL, simplification, guessed parent province or raw SVG/HTML is accepted.
export function convertDistrictMaps(input:unknown,sourceInput:unknown,now=new Date()):DistrictMap[] {
  const source=districtSourceSchema.parse(sourceInput);
  if(source.sourceDate>now.toISOString().slice(0,10)||source.reviewedAt>now.toISOString().slice(0,10)||source.reviewedAt<source.sourceDate)throw new Error("Invalid source review date");
  const data=collection.parse(input),groups=new Map<string,typeof data.features>();let vertices=0;
  for(const feature of data.features){const polygons=feature.geometry.type==="Polygon"?[feature.geometry.coordinates]:feature.geometry.coordinates;for(const polygon of polygons)for(const ring of polygon)vertices+=ring.length;if(vertices>500000)throw new Error("Vertex limit");const code=feature.properties.provinceCode;groups.set(code,[...(groups.get(code)??[]),feature]);}
  return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([provinceCode,features])=>{
    if(features.length>100)throw new Error("Province district count limit");
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const feature of features){const polygons=feature.geometry.type==="Polygon"?[feature.geometry.coordinates]:feature.geometry.coordinates;for(const polygon of polygons)for(const ring of polygon)for(const coordinate of ring){const [x,y]=project(coordinate);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}}
    const width=right-left,height=bottom-top;if(width<=0||height<=0)throw new Error("Degenerate geometry");
    const scale=Math.min(960/width,660/height),offsetX=(1000-width*scale)/2,offsetY=(700-height*scale)/2;
    const paths=features.map(feature=>{
      const polygons=feature.geometry.type==="Polygon"?[feature.geometry.coordinates]:feature.geometry.coordinates;
      const d=polygons.flatMap(polygon=>polygon.map(ring=>ring.map((coordinate,index)=>{const [x,y]=project(coordinate);return `${index?"L":"M"}${((x-left)*scale+offsetX).toFixed(1)} ${((y-top)*scale+offsetY).toFixed(1)}`;}).join("")+"Z")).join("");
      return {slug:districtSlug(feature.properties.name),name:feature.properties.name,d};
    });
    return districtMapSchema.parse({provinceCode,viewBox:"0 0 1000 700",source,paths});
  });
}
function readInput(file:string,limit:number){const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size<1||stat.size>limit)throw new Error("Invalid input file");const bytes=readFileSync(file);if(bytes.length>limit)throw new Error("Input byte limit");return bytes;}
export function importDistrictMaps(sourceFile:string,reviewFile:string,workspace=process.cwd()){
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const bytes=readInput(sourceFile,20*1024*1024),review=districtSourceSchema.parse(JSON.parse(decoder.decode(readInput(reviewFile,8192))));
  if(createHash("sha256").update(bytes).digest("hex")!==review.sourceSha256)throw new Error("Reviewed source hash mismatch");
  const maps=convertDistrictMaps(JSON.parse(decoder.decode(bytes)),review);
  const root=path.resolve(workspace),directory=path.join(root,"apps","web","src","data","district-maps");
  // Every existing path component must be a directory, never a symlink/junction.
  let current=root;
  if(!lstatSync(root).isDirectory()||lstatSync(root).isSymbolicLink())throw new Error("Invalid workspace");
  for(const segment of ["apps","web","src","data","district-maps"]){current=path.join(current,segment);try{const stat=lstatSync(current);if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("Unsafe output directory");}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;mkdirSync(current);}}
  for(const map of maps){const destination=path.join(directory,`${map.provinceCode}.json`);try{lstatSync(destination);throw new Error("Existing map preserved; review changes before replacement");}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}}
  // Stage all outputs first. Existing approved maps are never silently overwritten.
  const staged:{temporary:string;destination:string}[]=[];
  try{
    for(const map of maps){const destination=path.join(directory,`${map.provinceCode}.json`),temporary=path.join(directory,`.import-${randomBytes(16).toString("hex")}.tmp`);const descriptor=openSync(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL,0o600);staged.push({temporary,destination});try{writeFileSync(descriptor,JSON.stringify(map));}finally{closeSync(descriptor);}}
    for(const item of staged)linkSync(item.temporary,item.destination);
  }finally{for(const item of staged){try{unlinkSync(item.temporary);}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}}}
  return {provinces:maps.length,districts:maps.reduce((count,map)=>count+map.paths.length,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{if(process.argv.length!==4)throw new Error("Expected normalized GeoJSON and reviewed source JSON files");console.log(JSON.stringify(importDistrictMaps(process.argv[2],process.argv[3])));}catch{console.error("District import refused. Check source review, geometry and existing output; no input contents are printed.");process.exitCode=1;}}
