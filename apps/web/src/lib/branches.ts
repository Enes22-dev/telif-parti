import {z} from "zod";
import data from "../content/branches.json";
import type {GalleryItem} from "./gallery";
export const branchKey=z.enum(["kadin-kollari","genclik-kollari"]);
export type BranchKey=z.infer<typeof branchKey>;
const photo=z.string().max(300).refine(v=>/^\/images\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpg|jpeg)$/.test(v)||(/^\/medya\//.test(v)&&z.string().uuid().safeParse(v.slice(7)).success),"Invalid photo");
const video=z.string().max(300).refine(v=>/^\/(?:images|preview)\/[a-zA-Z0-9/_-]+\.(?:mp4|webm)$/.test(v)||(/^\/medya\//.test(v)&&z.string().uuid().safeParse(v.slice(7)).success),"Invalid video");
const text=z.string().trim().min(1).max(200);
export const branchMemberSchema=z.object({id:z.string().uuid(),branch:branchKey,name:text,role:text,chair:z.boolean(),photo:photo.nullable(),published:z.boolean()}).strict();
export const branchActivitySchema=z.object({id:z.string().uuid(),branch:branchKey,title:text,description:z.string().trim().min(1).max(10000),published:z.boolean(),publishedAt:z.string().datetime(),photos:z.array(photo).max(50),videos:z.array(z.object({src:video,poster:photo.optional()}).strict()).max(20),sendPhotosToGallery:z.boolean(),sendVideosToGallery:z.boolean()}).strict();
export const branchesSchema=z.object({members:z.array(branchMemberSchema).max(300),activities:z.array(branchActivitySchema).max(500)}).strict().superRefine((value,ctx)=>{for(const rows of [value.members,value.activities])if(new Set(rows.map(r=>r.id)).size!==rows.length)ctx.addIssue({code:"custom",message:"Duplicate identity"});for(const branch of branchKey.options)if(value.members.filter(m=>m.branch===branch&&m.chair&&m.published).length>1)ctx.addIssue({code:"custom",message:"Only one published chair per branch"});});
export type BranchData=z.infer<typeof branchesSchema>;
export function branchContent(preview:boolean):BranchData{return preview?branchesSchema.parse(data):{members:[],activities:[]};}
export function branchView(input:BranchData,branch:BranchKey,now=new Date()){return {members:input.members.filter(m=>m.branch===branch&&m.published).sort((a,b)=>Number(b.chair)-Number(a.chair)),activities:input.activities.filter(a=>a.branch===branch&&a.published&&new Date(a.publishedAt)<=now).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))};}
export function branchGallery(input:BranchData,now=new Date()):GalleryItem[]{return branchKey.options.flatMap(branch=>branchView(input,branch,now).activities.flatMap(activity=>[...(activity.sendPhotosToGallery?activity.photos.map((src,i)=>({id:activity.id+":photo:"+i,type:"image" as const,src,title:activity.title,publishedAt:activity.publishedAt})):[]),...(activity.sendVideosToGallery?activity.videos.map((v,i)=>({id:activity.id+":video:"+i,type:"video" as const,...v,title:activity.title,publishedAt:activity.publishedAt})):[])]));}
