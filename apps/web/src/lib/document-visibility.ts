import type {SiteContent} from "@cem/core";
import type {CmsBlock} from "@cem/core/cms";
function documentLink(href:string|undefined){const path=href?.split(/[?#]/)[0];return path==="/belgeler"||!!path?.startsWith("/belgeler/");}
export function documentVisibility(content:SiteContent,blocks:Record<string,CmsBlock[]>={}){
 const policyLink=(href:string|undefined)=>!!href&&/^\/politikalar(?:[/?#]|$)/.test(href);
 const policyPages={...content.pages};delete policyPages.politikalar;
 const visiblePages={...policyPages};for(const [key] of Object.entries(visiblePages)){if(key.includes("kadin-kollari")&&!content.features.womenBranch||key.includes("genclik-kollari")&&!content.features.youthBranch)delete visiblePages[key];}
 content={...content,pages:visiblePages,entries:content.entries.filter(entry=>entry.kind!=="politika"),navigation:content.navigation.flatMap(item=>{if(policyLink(item.href))return [];if(!item.children)return [item];const children=item.children.filter(child=>!policyLink(child.href));return children.length?[{...item,children}]:[];})};
 blocks=Object.fromEntries(Object.entries(blocks).filter(([key])=>key!=="politikalar").map(([key,value])=>[key,value.filter(block=>block.type!=="link"||!policyLink(block.href))]));
 if(content.features.documents)return {...content,managedBlocks:blocks};
 const pages={...content.pages};delete pages.belgeler;
 const navigation=content.navigation.flatMap(item=>{if(documentLink(item.href))return [];if(!item.children)return [item];const children=item.children.filter(child=>!documentLink(child.href));return children.length?[{...item,children}]:[];});
 const managedBlocks=Object.fromEntries(Object.entries(blocks).filter(([key])=>key!=="belgeler").map(([key,value])=>[key,value.filter(block=>block.type!=="link"||!documentLink(block.href))]));
 return {...content,pages,navigation,managedBlocks};
}
