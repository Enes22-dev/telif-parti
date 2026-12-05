import { managementListHref,managementPageSize,type ManagementListQuery,type ManagementListPath } from "@cem/core/management";
export default function ManagementListNavigation({path,query,nextCursor,count,invalidRecords,documents=false}:{path:ManagementListPath;query:ManagementListQuery;nextCursor:string|null;count:number;invalidRecords:number;documents?:boolean}){
  return <section className="management-list-controls" aria-label="Kayıt arama ve sayfalama">
    <form action={path} method="get"><input type="hidden" name="scope" value={query.scope}/><label>Başlıkta ara<input name="q" type="search" maxLength={80} defaultValue={query.q??""}/></label>
      {!documents&&<div className="management-kind"><label htmlFor="list-kind">İçerik türü filtresi</label><select id="list-kind" name="kind" defaultValue={query.kind??""}><option value="">Tüm türler</option><option value="haber">Haber</option><option value="gundem">Gündem</option><option value="politika">Politika</option><option value="kisi">Kadro</option></select></div>}
      <button type="submit">Kayıtları bul</button><a href={managementListHref(path,{scope:query.scope})}>Filtreleri temizle</a></form>
    <p>Bu sayfada {count} kayıt gösteriliyor; sayfa başına en fazla {managementPageSize} kayıt. Sayfa değiştirmeden önce düzenlemelerinizi kaydedin.</p>
    {count===0&&<p>Bu aramada görüntülenebilen kayıt yok.</p>}
    {invalidRecords>0&&<p role="status">{invalidRecords} kayıt şemasıyla uyuşmadığı için gösterilemedi. Operatör kontrolü gerekiyor.</p>}
    <nav aria-label="Kayıt sayfaları">{query.after&&<a href={managementListHref(path,query)}>İlk sayfaya dön</a>}{nextCursor&&<a href={managementListHref(path,query,nextCursor)}>Daha eski kayıtlar</a>}</nav>
  </section>;
}
