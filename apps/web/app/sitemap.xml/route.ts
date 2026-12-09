import { getSiteUrl, renderSitemapIndex } from '@ephoenix/seo';
import { cacheLife } from 'next/cache';
import { sitemapRefs } from '@/lib/sitemaps';

async function sitemapIndexXml(): Promise<string> {
  'use cache';
  cacheLife('max');
  return renderSitemapIndex(getSiteUrl(), sitemapRefs());
}

/** GET /sitemap.xml: the sitemap index (robots.txt points here). */
export async function GET(): Promise<Response> {
  return new Response(await sitemapIndexXml(), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}
