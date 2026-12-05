/** Browser clipboard boundary. Library-managed Trusted Types; no application HTML sinks. */
import createDOMPurify from 'dompurify';
import {EDITOR_TAGS,EDITOR_ATTRIBUTES,EDITOR_MAX_HTML,EDITOR_MAX_DEPTH,editorUrl,editorImageUrl,editorVideoUrl,editorStyle} from '@cem/core/editor-security';
const purifier=typeof window==='undefined'?null:createDOMPurify(window);
if(purifier)purifier.addHook('uponSanitizeAttribute',(node,data)=>{
 // SEC: DOMPurify's attribute union is narrowed per element and by value.
 const tag=node.nodeName.toLowerCase(),allowed=Object.hasOwn(EDITOR_ATTRIBUTES,tag)?EDITOR_ATTRIBUTES[tag]:[];
 if(!allowed.includes(data.attrName)){data.keepAttr=false;return;}
 if(data.attrName==='style'){data.attrValue=editorStyle(data.attrValue);data.keepAttr=!!data.attrValue;}
 if(data.attrName==='href')data.keepAttr=editorUrl(data.attrValue);
 if(data.attrName==='src')data.keepAttr=(tag==='video'?editorVideoUrl:editorImageUrl)(data.attrValue);if(data.attrName==='preload')data.keepAttr=data.attrValue==='metadata';
 if(data.attrName==='target')data.keepAttr=data.attrValue==='_blank';
 if(['width','height'].includes(data.attrName))data.keepAttr=/^[1-9][0-9]{0,3}$/.test(data.attrValue)&&Number(data.attrValue)<=8192;
});
if(purifier)purifier.addHook('afterSanitizeAttributes',node=>{if(node.nodeName==='A')node.setAttribute('rel','noopener noreferrer nofollow');if(node.nodeName==='IMG'&&(!node.getAttribute('src')||!node.getAttribute('alt')?.trim()))node.remove();});
export function sanitizeClientHtml(input:string){
 if(!purifier||new TextEncoder().encode(input).length>EDITOR_MAX_HTML)throw Error('Yapıştırılan içerik çok büyük.');
 const config={ALLOWED_TAGS:[...EDITOR_TAGS,'b','i'],ALLOWED_ATTR:[...new Set(Object.values(EDITOR_ATTRIBUTES).flat())],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false,FORBID_CONTENTS:['script','style','svg','math','iframe','object','embed','form','noscript','template'],FORBID_TAGS:['script','style','svg','math','iframe','object','embed','form','input','noscript','template']};
 // SEC: Aliases are normalized only after parsing/sanitization, not by rewriting untrusted HTML.
 const first=purifier.sanitize(input,config).replaceAll('<b>','<strong>').replaceAll('</b>','</strong>').replaceAll('<i>','<em>').replaceAll('</i>','</em>');
 const second=purifier.sanitize(first,config);if(first!==second)throw Error('Kararsız HTML içeriği reddedildi.');
 return second;
}
export function cleanEditorFragment(input:string){
 const html=sanitizeClientHtml(input);if(!purifier)throw Error('Browser required');
 const fragment=purifier.sanitize(html,{ALLOWED_TAGS:EDITOR_TAGS,ALLOWED_ATTR:[...new Set(Object.values(EDITOR_ATTRIBUTES).flat())],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false,RETURN_DOM_FRAGMENT:true});
 // SEC: Depth is checked iteratively; hostile nesting cannot recurse through our editor parser.
 const pending:[Node,number][]=[[fragment,0]];while(pending.length){const [node,depth]=pending.pop()!;if(depth>EDITOR_MAX_DEPTH)throw Error('İçerik en fazla 20 seviye iç içe olabilir.');for(const child of node.childNodes)pending.push([child,depth+1]);}
 for(const a of fragment.querySelectorAll('a'))a.setAttribute('rel','noopener noreferrer nofollow');return fragment;
}
