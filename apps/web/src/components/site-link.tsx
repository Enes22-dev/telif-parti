import React from "react";
import NextLink from 'next/link';import {Children,isValidElement,type ReactNode,type ComponentProps} from 'react';
function text(children:ReactNode):string{return Children.toArray(children).map(c=>typeof c==='string'||typeof c==='number'?String(c):isValidElement<{children?:ReactNode}>(c)?text(c.props.children):'').join(' ').replace(/\s+/g,' ').trim().slice(0,180);}
export default function SiteLink(props:ComponentProps<typeof NextLink>){return <NextLink {...props} title={props.title||props['aria-label']||text(props.children)||'Bağlantıyı aç'}/>;}
export function SiteAnchor(props:ComponentProps<'a'>){const external=typeof props.href==='string'&&/^https:\/\//.test(props.href);return <a {...props} title={props.title||props['aria-label']||text(props.children)||'Bağlantıyı aç'} {...(external?{target:'_blank',rel:[...new Set((props.rel??'').split(' ').concat(['noopener','noreferrer']))].filter(Boolean).join(' ')}:{})}/>;}

