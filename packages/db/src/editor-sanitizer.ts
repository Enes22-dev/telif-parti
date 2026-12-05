/** Server HTML import boundary: independent parser, bounded input, allowlist and stable reparse. */
import sanitizeHtml from 'sanitize-html';
import {EDITOR_TAGS,EDITOR_ATTRIBUTES,EDITOR_MAX_HTML,EDITOR_MAX_DEPTH,editorUrl,editorImageUrl,editorVideoUrl,editorStyle} from '@cem/core/editor-security';
import {editorBlocksHtml} from '@cem/core/editor-html';
import {richSchema,type RichBlock} from '@cem/core/workspace';
export function sanitizeEditorHtml(input:string,limit=EDITOR_MAX_HTML){
 // SEC: Bound actual UTF-8 bytes before parser work; do not trust browser cleaning.
 if(typeof input!=='string'||Buffer.byteLength(input)>limit)throw Error('Editor HTML size exceeded');
 const options:sanitizeHtml.IOptions={allowedTags:EDITOR_TAGS,allowedAttributes:EDITOR_ATTRIBUTES,allowedSchemes:['http','https','mailto'],allowProtocolRelative:false,parseStyleAttributes:false,nestingLimit:EDITOR_MAX_DEPTH,nonTextTags:['script','style','textarea','option','xmp','noscript','svg','math','iframe','object','embed','form','template'],
 transformTags:{'*':(name,attributes)=>{
  // SEC: Never preserve arbitrary CSS, events, dataset, namespace or URL attributes.
  const tagName=name==='b'?'strong':name==='i'?'em':name,attribs={...attributes};
  if(attribs.style){const style=editorStyle(attribs.style);if(style)attribs.style=style;else delete attribs.style;}
  if(tagName==='a'){if(!editorUrl(attribs.href??''))delete attribs.href;attribs.rel='noopener noreferrer nofollow';if(attribs.target!=='_blank')delete attribs.target;}
  if(tagName==='video'){if(!editorVideoUrl(attribs.src??''))delete attribs.src;attribs.controls='';attribs.preload='metadata';}if(tagName==='img'){if(!editorImageUrl(attribs.src??''))delete attribs.src;for(const key of ['width','height'])if(!/^[1-9][0-9]{0,3}$/.test(attribs[key]??'')||Number(attribs[key])>8192)delete attribs[key];}
  return {tagName,attribs};
 }},exclusiveFilter:frame=>frame.tag==='img'&&(!frame.attribs.src||!frame.attribs.alt?.trim())};
 const first=sanitizeHtml(input,options),second=sanitizeHtml(first,options);
 // SEC: A parser-mutating result is rejected, never repeatedly guessed into acceptance.
 if(first!==second)throw Error('Unstable editor markup');return second;
}
export function validatedEditorBlocks(input:unknown):RichBlock[]{
 // SEC: Stored content is typed JSON, not HTML; independently check its canonical HTML before saving/rendering.
 const blocks=richSchema.parse(input);for(const b of blocks)sanitizeEditorHtml(editorBlocksHtml([b]),1048576);return blocks;
}
