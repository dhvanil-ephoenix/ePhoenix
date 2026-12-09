import { absoluteUrl } from './url';

export type ChangeFrequency =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

export interface SitemapImage {
  /** Absolute image URL. */
  url: string;
}

export interface SitemapUrl {
  path: string;
  /** Images on the page (Google image sitemap extension); at most 1,000 per URL. */
  images?: readonly SitemapImage[];
  lastModified?: Date | string | null;
  changeFrequency?: ChangeFrequency;
  /** 0.0 – 1.0 */
  priority?: number;
}

export interface SitemapRef {
  /** Path of a child sitemap, for example /sitemaps/pages.xml */
  path: string;
  lastModified?: Date | string | null;
}

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
};

export function xmlEscape(value: string): string {
  return value.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

function isoDate(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>';
const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const IMAGE_NS = 'http://www.google.com/schemas/sitemap-image/1.1';

/** Sitemap index XML that lists child sitemaps. Paths are made absolute against the site URL. */
export function renderSitemapIndex(siteUrl: string, sitemaps: readonly SitemapRef[]): string {
  const items = sitemaps.map((ref) => {
    const lastmod = isoDate(ref.lastModified);
    return `<sitemap><loc>${xmlEscape(absoluteUrl(siteUrl, ref.path))}</loc>${
      lastmod ? `<lastmod>${lastmod}</lastmod>` : ''
    }</sitemap>`;
  });
  return `${HEAD}<sitemapindex xmlns="${NS}">${items.join('')}</sitemapindex>`;
}

/**
 * <urlset> XML for one child sitemap. URLs are canonical (normalised, absolute) and duplicates
 * are dropped; priority is clamped to 0–1. Absolute image URLs become <image:image> entries (the
 * image namespace is declared only when there are any).
 */
export function renderUrlSet(siteUrl: string, urls: readonly SitemapUrl[]): string {
  const seen = new Set<string>();
  const items: string[] = [];
  let hasImages = false;
  for (const entry of urls) {
    const loc = absoluteUrl(siteUrl, entry.path);
    if (seen.has(loc)) continue;
    seen.add(loc);
    const lastmod = isoDate(entry.lastModified);
    const priority =
      entry.priority === undefined
        ? undefined
        : Math.min(1, Math.max(0, entry.priority)).toFixed(1);
    const images = [...new Set((entry.images ?? []).map((image) => image.url))]
      .filter((url) => /^https?:\/\//.test(url))
      .slice(0, 1000);
    if (images.length) hasImages = true;
    items.push(
      `<url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${
        entry.changeFrequency ? `<changefreq>${entry.changeFrequency}</changefreq>` : ''
      }${priority ? `<priority>${priority}</priority>` : ''}${images
        .map((url) => `<image:image><image:loc>${xmlEscape(url)}</image:loc></image:image>`)
        .join('')}</url>`
    );
  }
  const imageNs = hasImages ? ` xmlns:image="${IMAGE_NS}"` : '';
  return `${HEAD}<urlset xmlns="${NS}"${imageNs}>${items.join('')}</urlset>`;
}
