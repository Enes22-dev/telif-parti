import {readBannerMedia} from "@cem/db/banner-store";
import GalleryViewer from "./gallery-viewer";
import {branchContent,branchGallery} from "../lib/branches";
import {getContent} from "../lib/content";
import {editorialContent} from "../lib/editorial";
import {galleryItems,gallerySelections} from "../lib/gallery";
import {getSocialPosts} from "../lib/social-content";
import {PageHeading} from "./content-ui";
import {z} from "zod";
import {getInternalAdmin} from "../lib/internal-admin";
import {boundedJson} from "../lib/bounded-json";
const publicGallerySchema=z.object({items:z.array(z.object({id:z.string().uuid(),type:z.enum(["image","video"]),title:z.string().max(160),publishedAt:z.string().datetime()}).strict()).max(200)}).strict();
// Media an admin explicitly added to the gallery (database). Failure shows the rest of the gallery.
async function databaseGallery(preview:boolean){if(preview&&process.env.CEM_LOCAL_PUBLIC_BRIDGE!=="true")return [];try{const response=await getInternalAdmin("/api/public/gallery");if(!response.ok)return [];const value=publicGallerySchema.parse(await boundedJson(response));return value.items.map(m=>({id:m.id,type:m.type,src:"/medya/"+m.id,title:m.title||"Galeri",publishedAt:m.publishedAt}));}catch{return [];}}
export default async function GalleryPage({type}:{type:"image"|"video"}){
 const content=await getContent(),stored=await databaseGallery(content.preview),media=content.preview&&process.env.CEM_BANNER_PREVIEW_ROOT?(await readBannerMedia()).filter(m=>m.gallery):[],items=[...stored,...media.map(m=>({id:m.id,type:m.type,src:m.url,title:m.title||"Galeri",publishedAt:m.createdAt})),...(content.workspace?.stories??[]).filter(()=>false).flatMap(s=>[...(s.photo?[{id:s.id+":cover",type:"image" as const,src:s.photo.desktop,title:s.title,publishedAt:s.date}]:[]),...s.blocks.filter(b=>b.type==="image"&&b.photo).map(b=>({id:s.id+":"+b.id,type:"image" as const,src:b.photo!.desktop,title:s.title,publishedAt:s.date}))]),...branchGallery({...branchContent(content.preview),activities:branchContent(content.preview).activities.filter(a=>a.branch==="kadin-kollari"?content.features.womenBranch:content.features.youthBranch)}),...galleryItems(gallerySelections(content.preview),content.entries,editorialContent(content.preview).articles,await getSocialPosts(content.preview))].filter(item=>item.type===type).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).filter((item,index,all)=>all.findIndex(other=>other.type===item.type&&other.src===item.src)===index);
 return <div className="page-content"><PageHeading title={type==="image"?"Foto Galeri":"Video Galeri"} intro=""/><GalleryViewer items={items}/></div>;
}
