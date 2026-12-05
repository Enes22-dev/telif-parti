import "server-only";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { provinces } from "@cem/core";
import { districtMapSchema, districtMapByteLimit } from "@cem/core/district-map";

export const getDistrictMap = cache(async(code:string) => {
  if(!provinces.some(province=>province.code===code))return null;
  try{
    const file=path.join(process.cwd(),"src","data","district-maps",`${code}.json`),stat=await lstat(file);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>districtMapByteLimit)return null;
    const bytes=await readFile(file);if(bytes.length>districtMapByteLimit)return null;
    const value=districtMapSchema.parse(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
    if(value.source.reviewedAt>new Date().toISOString().slice(0,10)||value.source.reviewedAt<value.source.sourceDate)return null;
    return value.provinceCode===code?value:null;
  }catch{return null;}
});
