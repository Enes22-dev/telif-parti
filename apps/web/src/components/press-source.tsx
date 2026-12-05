import {SiteAnchor} from "./site-link";
import React from "react";
import type {PressReference} from "../lib/editorial";
export default function PressSource({source,label}:{source:PressReference["source"];label:string}){
 if(!source?.url)return null;
 return <footer className="press-source"><span>{label}</span><SiteAnchor href={source.url} target="_blank" rel="noopener noreferrer">{source.label??new URL(source.url).hostname}<span aria-hidden="true"> ↗</span></SiteAnchor></footer>;
}
