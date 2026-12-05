import {SiteAnchor} from "./site-link";
import Link from "./site-link";
import * as React from "react";
import type { CmsBlock } from "@cem/core/cms";
export default function ManagedBlocks({blocks}:{blocks:CmsBlock[]}){
  return <React.Fragment>{blocks.map(block=>block.type==="heading"?block.level==="h2"?<h2 key={block.id}>{block.text}</h2>:<h3 key={block.id}>{block.text}</h3>:block.type==="paragraph"?<p key={block.id}>{block.text}</p>:block.type==="list"?<ul key={block.id}>{block.items.map((item,index)=><li key={index}>{item}</li>)}</ul>:block.href.startsWith("/")?<Link key={block.id} href={block.href}>{block.label}</Link>:<SiteAnchor key={block.id} href={block.href} rel="noopener noreferrer">{block.label}</SiteAnchor>)}</React.Fragment>;
}
