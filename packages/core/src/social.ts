import { z } from "zod";
// Internal normalized input only. The official API adapter must verify account ownership.
const post=z.object({id:z.string().regex(/^[0-9]{1,40}$/),accountId:z.string().regex(/^[0-9]{1,40}$/),caption:z.string().max(10000),publishedAt:z.string().datetime({offset:true}),permalink:z.string().max(300).refine(value=>{try{const url=new URL(value);return url.origin==="https://www.instagram.com"&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/(?:p|reel)\/[A-Za-z0-9_-]+\/$/.test(url.pathname);}catch{return false;}})}).strict();
export const socialCardSchema=post.extend({state:z.enum(["PENDING","HIDDEN"]),localSummary:z.string().max(1000).optional()}).strict();
export type SocialCard=z.infer<typeof socialCardSchema>;
export function mergeInstagramPage(accountId:string,current:unknown,incoming:unknown):SocialCard[]{
 const account=z.string().regex(/^[0-9]{1,40}$/).parse(accountId),existing=z.array(socialCardSchema).max(500).parse(current),batch=z.array(post).max(100).parse(incoming);
 const cards=new Map<string,SocialCard>();for(const card of existing){if(card.accountId!==account||cards.has(card.id))throw new Error("Social account or identity rejected");cards.set(card.id,card);}
 const seen=new Set<string>();for(const source of batch){if(source.accountId!==account||seen.has(source.id))throw new Error("Social account or identity rejected");seen.add(source.id);const old=cards.get(source.id);cards.set(source.id,{...source,state:old?.state??"PENDING",...(old?.localSummary!==undefined?{localSummary:old.localSummary}:{})});}
 if(cards.size>500)throw new Error("Social queue quota exceeded");return [...cards.values()];
}
