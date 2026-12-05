/** Editor boundary: bounded text, typed URLs and four CSS properties; never executable HTML. */
export const EDITOR_MAX_HTML=262144;
export const EDITOR_MAX_TEXT=100000;
export const EDITOR_MAX_DEPTH=20;
export const EDITOR_TAGS=['table','tbody','thead','tr','td','th','video','p','br','strong','em','u','s','h1','h2','h3','h4','h5','h6','blockquote','pre','code','ul','ol','li','a','img','hr','span'];
export const EDITOR_ATTRIBUTES:Record<string,string[]>={video:['src','controls','preload'],a:['href','rel','target'],img:['src','alt','width','height'],span:['style'],p:['style'],h1:['style'],h2:['style'],h3:['style'],h4:['style'],h5:['style'],h6:['style'],li:['style']};
export function editorUrl(value:string):boolean{
 // SEC: Decode obfuscation only for validation; reject controls, credentials and non-navigation schemes.
 if(!value||value.length>2048||/[\u0000-\u0020\u007f\\]/u.test(value)||/&(?:#|[a-z]+;)/i.test(value))return false;
 let decoded=value;try{for(let i=0;i<2;i++)decoded=decodeURIComponent(decoded);}catch{return false;}
 if(/[\u0000-\u0020\u007f\\]/u.test(decoded))return false;
 try{const url=new URL(decoded,'https://cem-editor.invalid');if(url.username||url.password)return false;
 if(url.protocol==='mailto:'){
 const mailbox=url.pathname,at=mailbox.indexOf('@');if(url.search||url.hash||at<1||at!==mailbox.lastIndexOf('@')||at>64)return false;
 const local=mailbox.slice(0,at),domain=mailbox.slice(at+1),labels=domain.split('.');
 // SEC: Bounded, single-quantifier checks avoid ambiguous email regex backtracking.
 return /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/i.test(local)&&domain.length<=253&&labels.length>=2&&labels.every(label=>label.length>=1&&label.length<=63&&/^[a-z0-9-]+$/i.test(label)&&!label.startsWith('-')&&!label.endsWith('-'))&&/^[a-z]{2,63}$/i.test(labels.at(-1)!);
 }
 return ['http:','https:'].includes(url.protocol)&&!value.startsWith('//');}catch{return false;}
}
export function editorImageUrl(value:string){
 // SEC: Image imports cannot fetch external hosts, embed data or traverse directories.
 return /^\/(?:medya\/[0-9a-f-]{36}|banner-media\/[0-9a-f-]{36}\.webp|images\/[a-z0-9/-]+\.webp)$/.test(value);
}
export function editorStyle(value:string){
 // SEC: Reject CSS parser escape/comment/function tricks before parsing a tiny property allowlist.
 if(value.length>512||/[\\@()\/]|(?:url|expression)/i.test(value))return '';
 const out:string[]=[];
 for(const declaration of value.split(';')){if(!declaration.trim())continue;const pair=declaration.split(':');if(pair.length!==2)return '';const key=pair[0].trim().toLowerCase(),v=pair[1].trim();
 const valid=(['color','background-color'].includes(key)&&/^#[a-f0-9]{6}$/i.test(v))||(key==='font-size'&&/^(?:[89]|[1-6][0-9]|7[0-2])px$/.test(v))||(key==='text-align'&&/^(?:left|center|right|justify)$/.test(v));
 if(key==='font-family'&&Object.values(editorFonts).includes(v as typeof editorFonts[keyof typeof editorFonts]))out.push(key+':'+v);else if(valid)out.push(`${key}:${v}`);
 }
 return out.join(';');
}
export function escapeEditorText(value:string){return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const editorFonts={site:'inherit',sans:'Arial, sans-serif',serif:'Georgia, serif',mono:'Consolas, monospace',arial:'Arial, sans-serif',calibri:'Calibri, Arial, sans-serif',cambria:'Cambria, Georgia, serif',times:'"Times New Roman", Times, serif',georgia:'Georgia, serif',verdana:'Verdana, Arial, sans-serif',tahoma:'Tahoma, Arial, sans-serif',trebuchet:'"Trebuchet MS", Arial, sans-serif',courier:'"Courier New", Courier, monospace',consolas:'Consolas, monospace',garamond:'Garamond, Georgia, serif',palatino:'"Palatino Linotype", Palatino, serif',segoe:'"Segoe UI", Arial, sans-serif',impact:'Impact, Arial, sans-serif',helvetica:'Helvetica, Arial, sans-serif',bookman:'"Bookman Old Style", Georgia, serif',candara:'Candara, Arial, sans-serif',century:'"Century Gothic", Arial, sans-serif',comic:'"Comic Sans MS", cursive',franklin:'"Franklin Gothic Medium", Arial, sans-serif',lucida:'"Lucida Sans Unicode", Arial, sans-serif'} as const;
export type EditorFont=keyof typeof editorFonts;

export function editorVideoUrl(value:string){return /^\/(?:medya\/[0-9a-f-]{36}|banner-media\/[0-9a-f-]{36}\.mp4)$/.test(value);}
