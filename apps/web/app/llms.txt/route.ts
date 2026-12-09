import { getSiteUrl } from '@ephoenix/seo';
import { cacheLife, cacheTag } from 'next/cache';
import {
  loadCaseStudiesCached,
  loadIndustriesLive,
  loadPostsCached,
  loadServiceCategoriesLive,
  loadServicesLive
} from '@/lib/catalog/loaders';
import { catalogTags } from '@/lib/catalog/paths';
import { renderLlmsTxt } from '@/lib/llms';
import { llmsIntro } from '@/lib/site-data';
import { SITE_SETTINGS_TAG, loadSiteSettings } from '@/lib/site-settings';

/** How many recent posts /llms.txt lists. */
const POSTS = 48;

async function llmsTxt(): Promise<string> {
  'use cache';
  cacheTag(
    SITE_SETTINGS_TAG,
    catalogTags.serviceCategories,
    catalogTags.services,
    catalogTags.industries,
    catalogTags.caseStudies,
    catalogTags.posts
  );
  cacheLife('max');
  const [settings, categories, services, industries, caseStudies, first, second] =
    await Promise.all([
      loadSiteSettings(),
      loadServiceCategoriesLive(),
      loadServicesLive(),
      loadIndustriesLive(),
      loadCaseStudiesCached([], null, null, 100),
      loadPostsCached(1, 24, null, null),
      loadPostsCached(2, 24, null, null)
    ]);
  return renderLlmsTxt({
    siteUrl: getSiteUrl(),
    name: settings.name,
    intro: llmsIntro(settings.seo) ?? settings.description ?? settings.tagline,
    categories,
    services,
    industries,
    caseStudies,
    posts: [...first.items, ...second.items].slice(0, POSTS)
  });
}

/** GET /llms.txt: a plain-text map of the site for language models, generated from the database. */
export async function GET(): Promise<Response> {
  return new Response(await llmsTxt(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
