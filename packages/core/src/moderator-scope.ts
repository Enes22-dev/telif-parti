// Moderators may change only the Anasayfa, Parti and Deneme Kadro parts of the site settings. The server builds the
// saved object from the CURRENT settings and copies only these parts from the moderator's request, so any other
// value they send (donation IBAN, SEO, social links, contact, archive, unknown keys) is ignored.
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
export const MODERATOR_WORKSPACE_KEYS=['home','pages','pdfs','members','branches','offices','documents'] as const;
export function applyModeratorScope(currentValue:unknown,requestedValue:unknown):Obj{
 const current=obj(currentValue),requested=obj(requestedValue),cw=obj(current.workspace),rw=obj(requested.workspace);
 const workspace:Obj={...cw};for(const key of MODERATOR_WORKSPACE_KEYS)if(key in rw)workspace[key]=rw[key];
 workspace.settings={...obj(cw.settings),documentsEnabled:typeof obj(rw.settings).documentsEnabled==='boolean'?obj(rw.settings).documentsEnabled:obj(cw.settings).documentsEnabled};
 return {...current,...('banners' in requested?{banners:requested.banners}:{}),...(Object.keys(cw).length||Object.keys(rw).length?{workspace}:{})};
}
