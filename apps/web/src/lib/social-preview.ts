export const socialPlatforms = ["instagram", "twitter", "facebook", "youtube"] as const;
export type SocialPlatform = typeof socialPlatforms[number];
export const socialNames:Record<SocialPlatform,string> = {instagram:"Instagram",twitter:"X / Twitter",facebook:"Facebook",youtube:"YouTube"};
export type FeedPost={id:string;platform:SocialPlatform;type:"video"|"image";caption:string;publishedAt:string;href:string;poster:string;video?:string};
// Explicit local fixtures, never represented as imported or published party posts.
export const socialPreviewPosts:FeedPost[]=socialPlatforms.flatMap(platform=>[1,2,3].map((n)=>({
  id:String(n),platform,type:"image" as const,
  caption:`${socialNames[platform]} · Görsel paylaşımı ${n}`,
  publishedAt:`2026-10-23T${String(13-n).padStart(2,"0")}:00:00Z`,
  href:`/onizleme/sosyal/${platform}/${n}`,poster:n===1?"/images/hero-deneme-900.webp":n===2?"/images/identity/deneme-bayrak-mobile.webp":"/images/agenda/genel-baskan-mesaji-mobile.webp"
})));
export function latestSocialPosts(posts:FeedPost[],platform:SocialPlatform){return posts.filter(p=>p.platform===platform).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,4);}

export const socialAccounts:Record<SocialPlatform,string>={instagram:"https://example.org/deneme-parti",twitter:"https://example.org/deneme-parti",facebook:"https://example.org/deneme-parti",youtube:"https://example.org/deneme-parti"};
