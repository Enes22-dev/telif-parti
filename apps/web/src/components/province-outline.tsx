import {provinces} from "@cem/core";
import geometry from "../data/province-outlines.json";
export default function ProvinceOutline({code,ui}:{code:string;ui:Record<string,string>}){
 const province=provinces.find(item=>item.code===code),shape=geometry.paths.find(item=>item.code===code);if(!province||!shape)return null;
 const title=province.name+" · "+ui.provinceBoundary;
 return <section id="il-haritasi" className="province-map province-outline" aria-label={title} data-province-code={code}><h3>{title}</h3><svg viewBox={geometry.viewBox} role="img" aria-label={title}><title>{title}</title><path d={shape.d} fillRule="evenodd" vectorEffect="non-scaling-stroke"/></svg><p className="subtle">{ui.districtBoundaryPending}</p></section>;
}
