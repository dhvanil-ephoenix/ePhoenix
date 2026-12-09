import { getSiteUrl, renderUrlSet } from '@ephoenix/seo';
import { cacheLife, cacheTag } from 'next/cache';
import { isSitemapSection, sitemapTags, sitemapUrls, type SitemapSection } from '@/lib/sitemaps';

async function urlSetXml(section: SitemapSection): Promise<string> {
  'use cache';
  cacheTag('sitemap', `sitemap:${section}`, ...sitemapTags[section]);
  cacheLife('max');
  return renderUrlSet(getSiteUrl(), await sitemapUrls(section));
}

/** GET /sitemaps/<section>.xml: one child sitemap. Unknown sections are 404. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ name: string }> }
): Promise<Response> {
  const { name } = await context.params;
  const section = name.endsWith('.xml') ? name.slice(0, -4) : '';
  if (!isSitemapSection(section)) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(await urlSetXml(section), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}
