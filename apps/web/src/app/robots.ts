import type {MetadataRoute} from 'next';import {indexable,siteOrigin} from '../lib/seo';
export default function robots():MetadataRoute.Robots{return {rules:indexable()?{userAgent:'*',allow:'/',disallow:['/api/','/arama']}:{userAgent:'*',disallow:'/'},...(indexable()?{sitemap:siteOrigin()+'/sitemap.xml'}:{})};}
