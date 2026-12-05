import OfficeNews from "./office-news";
import {geographicDistricts} from "@cem/core/district-directory";
import DistrictSelector from "./district-selector";
import Link from "./site-link";
import {type Entry } from "@cem/core";
import {type Organisation } from "@cem/core/organisation";
import {getDistrictMap} from "../lib/district-map";
import ProvinceOutline from "./province-outline";
import DistrictMapView from "./district-map";
export default async function ProvinceLayout({organisation,slug,news,ui}:{organisation:Organisation;slug:string;news:Entry[];agenda:Entry[];ui:Record<string,string>}){
  const {office}=organisation;
  const directory=geographicDistricts(organisation.provinceCode),districtMap=directory.length?null:await getDistrictMap(organisation.provinceCode);
  return <><OfficeNews office={office} label={ui.provincePresidentLabel??"İl Başkanı"} news={news} ui={ui} regional={slug}/>
    <section className="content-section"><h2>{ui.districts}</h2>{directory.length?<DistrictSelector code={organisation.provinceCode} districts={directory} published={organisation.districts.map(({slug,active})=>({slug,active}))} ui={ui}/>:<div className="province-main-grid"><div>{organisation.districts.length?organisation.districts.map(district=><Link className="button outline" key={district.slug} href={`/teskilatlar/${slug}/${district.slug}`}>{district.name} →</Link>):<p>{ui.districtPending}</p>}</div>{districtMap?<DistrictMapView map={districtMap} active={organisation.active} districts={organisation.districts.map(({slug,name,active})=>({slug,name,active}))} ui={ui}/>:<ProvinceOutline code={organisation.provinceCode} ui={ui}/>}</div>}</section></>;
}
