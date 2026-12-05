/** Canonical export of typed editor JSON. No caller-supplied tags, attributes or executable markup. */
import {richSchema,blockRuns,type RichBlock} from './workspace';
import {editorFonts,escapeEditorText as esc} from './editor-security';
export function editorBlocksHtml(input:RichBlock[]){
 // SEC: Revalidate JSON at export; text and href are escaped in their own contexts.
 const blocks=richSchema.parse(input);let html='',list:''|'ul'|'ol'='';
 for(const b of blocks){const next=b.list?(b.list==='bullet'?'ul':'ol'):'';if(next!==list){if(list)html+=`</${list}>`;if(next)html+=`<${next}>`;list=next;}
 if(b.type==='table'){html+='<table><tbody>'+(b.tableCells??[]).map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';continue;}if(b.type==='video'){if(b.videoSource)html+='<video src="'+esc(b.videoSource)+'" controls preload="metadata"></video>';continue;}if(b.type==='rule'){html+='<hr>';continue;}
 if(b.type==='image'){if(b.photo)html+=`<img src="${esc(b.photo.desktop)}" alt="${esc(b.text)}">`;continue;}
 const text=blockRuns(b).map(r=>{let v=esc(r.text);if(b.type!=='code')v=v.replace(/\n/g,'<br>');if(r.bold)v=`<strong>${v}</strong>`;if(r.italic)v=`<em>${v}</em>`;if(r.underline)v=`<u>${v}</u>`;if(r.strike)v=`<s>${v}</s>`;v=`<span style="font-size:${r.size}px;color:${r.color}${r.highlight?';background-color:'+r.highlight:''}${r.font?';font-family:'+esc(editorFonts[r.font]):''}">${v}</span>`;return r.href?`<a href="${esc(r.href)}" rel="noopener noreferrer nofollow">${v}</a>`:v;}).join('');
 const tag=b.list?'li':b.type==='heading'?b.level??'h2':'p';const body=`<${tag} style="text-align:${b.align??'left'}">${text}</${tag}>`;
 html+=b.type==='quote'?`<blockquote>${body}</blockquote>`:b.type==='code'?`<pre><code>${text}</code></pre>`:body;
 }if(list)html+=`</${list}>`;return html;
}
