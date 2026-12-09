import {
  breadcrumbNode,
  breadcrumbTrail,
  buildMetadata,
  faqPageNode,
  faqQuestions,
  type FaqEntry,
  getSiteUrl,
  jsonLdGraph,
  organizationNode,
  webPageNode,
  websiteNode,
  type BreadcrumbItem,
  type BreadcrumbSegment,
  type SeoImage,
  type SeoOrganization,
  type Graph,
  type SeoSettings
} from '@ephoenix/seo';
import type { Metadata } from 'next';
import { loadMedia, type MediaImage } from './media';
import { SITE_LANGUAGE, isProductionSite } from './site-config';
import { toSiteData, type SiteData } from './site-data';
import { getSettings } from './site-settings';
import { uiText } from './ui-text';

const toSeoImage = (media: MediaImage | null): SeoImage | null =>
  media ? { url: media.src, width: media.width, height: media.height, alt: media.alt } : null;

/** SEO settings for this request, from site_settings and the environment. */
export async function getSeoSettings(site?: SiteData): Promise<SeoSettings> {
  const data = site ?? toSiteData(await getSettings());
  return {
    siteName: data.name,
    siteUrl: getSiteUrl(),
    titleTemplate: data.seo.titleTemplate,
    defaultDescription: data.seo.defaultDescription ?? data.description ?? data.tagline ?? '',
    twitterHandle: data.seo.twitterHandle,
    defaultImage: toSeoImage(await loadMedia(data.ogImageMediaId)),
    indexable: isProductionSite(),
    language: SITE_LANGUAGE
  };
}

/** The organisation node input, from site_settings. */
export async function getSeoOrganization(site: SiteData): Promise<SeoOrganization> {
  const [logo, image] = await Promise.all([
    loadMedia(site.logoMediaId),
    loadMedia(site.ogImageMediaId)
  ]);
  return {
    name: site.name,
    siteUrl: getSiteUrl(),
    description: site.description ?? site.tagline,
    logo: toSeoImage(logo),
    image: toSeoImage(image),
    address: site.contact.address,
    telephones: site.contact.phones,
    emails: site.contact.emails,
    sameAs: site.socials.map((social) => social.url)
  };
}

/** Site-wide JSON-LD: Organization (ProfessionalService) and WebSite. */
export async function siteJsonLd(site: SiteData): Promise<Graph> {
  const siteUrl = getSiteUrl();
  return jsonLdGraph([
    organizationNode(await getSeoOrganization(site)),
    websiteNode({
      siteUrl,
      name: site.name,
      description: site.description ?? site.tagline,
      language: SITE_LANGUAGE
    })
  ]);
}

export interface PageSeoInput {
  path: string;
  /** Page title without the site suffix; omit on the home page. */
  title?: string | null;
  description?: string | null;
  image?: SeoImage | null;
  noindex?: boolean;
  /** Open Graph type and article dates. */
  type?: 'website' | 'article';
  publishedTime?: string | null;
  modifiedTime?: string | null;
  /** Identity query parameters for the canonical (pagination). */
  query?: Readonly<Record<string, string | null | undefined>>;
  /** Ancestors and the page itself, without Home. */
  breadcrumbs?: readonly BreadcrumbSegment[];
  webPageType?: Parameters<typeof webPageNode>[0]['type'];
  /** FAQ entries rendered on the page: a FAQPage node, or the page's mainEntity when it is an FAQPage. */
  faqs?: readonly FaqEntry[];
  dateModified?: string | null;
}

/** Breadcrumb trail for a page: the one source for the visible breadcrumbs and the schema. */
export function pageTrail(breadcrumbs: readonly BreadcrumbSegment[] = []): BreadcrumbItem[] {
  return breadcrumbTrail(getSiteUrl(), breadcrumbs, uiText.home);
}

/** generateMetadata() result for a page. */
export async function pageMetadata(input: PageSeoInput): Promise<Metadata> {
  return buildMetadata({
    settings: await getSeoSettings(),
    path: input.path,
    title: input.title,
    description: input.description,
    image: input.image,
    noindex: input.noindex,
    type: input.type,
    publishedTime: input.publishedTime,
    modifiedTime: input.modifiedTime,
    query: input.query
  });
}

/** WebPage + BreadcrumbList JSON-LD for a page. */
export async function pageJsonLd(input: PageSeoInput): Promise<Graph> {
  const seo = await getSeoSettings();
  const trail = pageTrail(input.breadcrumbs);
  const url = trail.at(-1)?.url ?? seo.siteUrl;
  const title = input.title?.trim() || seo.siteName;
  const faqs = input.faqs ?? [];
  const isFaqPage = input.webPageType === 'FAQPage';
  return jsonLdGraph([
    webPageNode({
      siteUrl: seo.siteUrl,
      url,
      name: title,
      description: input.description?.trim() || seo.defaultDescription,
      language: seo.language,
      image: input.image ?? null,
      hasBreadcrumb: true,
      type: input.webPageType,
      dateModified: input.dateModified ?? null,
      mainEntity: isFaqPage ? faqQuestions(faqs) : undefined
    }),
    breadcrumbNode(url, trail),
    isFaqPage ? null : faqPageNode(url, seo.siteUrl, faqs)
  ]);
}
