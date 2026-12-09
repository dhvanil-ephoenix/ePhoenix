import type { Metadata } from 'next';
import type { SeoImage, SeoSettings } from './types';
import { absoluteAssetUrl, absoluteUrl } from './url';

export interface BuildMetadataInput {
  settings: SeoSettings;
  /** Route path of the page; normalised for the canonical URL. */
  path: string;
  /** Page title without the site suffix. Omit on the home page to use the site name alone. */
  title?: string | null;
  description?: string | null;
  /** Page-specific social image; falls back to settings.defaultImage. */
  image?: SeoImage | null;
  /** Keep this page out of search results (follow stays on). */
  noindex?: boolean;
  type?: 'website' | 'article';
  /** ISO dates for articles. */
  publishedTime?: string | null;
  modifiedTime?: string | null;
  /**
   * Query parameters that are part of this URL's identity (pagination: { page: '2' }). They are
   * added to the canonical and og:url in a stable order; empty values are dropped.
   */
  query?: Readonly<Record<string, string | null | undefined>>;
}

const TITLE_SLOT = /%s|\{title\}/;

/**
 * Applies the title template from site settings. Supports `%s` or `{title}` for the page title
 * and `{name}` for the site name. A template without a title slot falls back to `title | name`.
 * A title that already names the site ("AI Development Company | Acme Labs", as an SEO title is
 * often written in full) is used as it is, so the name never appears twice.
 */
export function applyTitleTemplate(template: string, title: string, siteName: string): string {
  const name = siteName.trim();
  if (name && title.toLowerCase().includes(name.toLowerCase())) return title.trim();
  const usable = TITLE_SLOT.test(template) ? template : '%s | {name}';
  return usable
    .replace(/\{name\}/g, siteName)
    .replace(TITLE_SLOT, title)
    .trim();
}

/** Appends identity query parameters (sorted by name, empty ones dropped) to a URL. */
export function withQuery(url: string, query: BuildMetadataInput['query']): string {
  const entries = Object.entries(query ?? {})
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? `${url}?${new URLSearchParams(entries).toString()}` : url;
}

/** "@handle" form of a Twitter/X handle, or undefined. */
export function twitterHandle(handle: string | null): string | undefined {
  const bare = handle?.trim().replace(/^@+/, '');
  return bare && /^\w{1,15}$/.test(bare) ? `@${bare}` : undefined;
}

/**
 * Next.js Metadata for one page: title from the settings template, an absolute canonical URL,
 * Open Graph and Twitter cards, and robots (noindex for the page or the whole deployment).
 */
export function buildMetadata(input: BuildMetadataInput): Metadata {
  const { settings } = input;
  const canonical = withQuery(absoluteUrl(settings.siteUrl, input.path), input.query);
  const pageTitle = input.title?.trim();
  const title = pageTitle
    ? applyTitleTemplate(settings.titleTemplate, pageTitle, settings.siteName)
    : settings.siteName;
  const description = input.description?.trim() || settings.defaultDescription;
  const image = input.image ?? settings.defaultImage;
  const images = image
    ? [
        {
          url: absoluteAssetUrl(settings.siteUrl, image.url),
          ...(image.width ? { width: image.width } : {}),
          ...(image.height ? { height: image.height } : {}),
          ...(image.alt ? { alt: image.alt } : {})
        }
      ]
    : undefined;
  const index = settings.indexable && !input.noindex;
  const type = input.type ?? 'website';

  return {
    metadataBase: new URL(`${settings.siteUrl}/`),
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: index
      ? {
          index: true,
          follow: true,
          googleBot: { index: true, follow: true, 'max-image-preview': 'large' }
        }
      : { index: false, follow: true, googleBot: { index: false, follow: true } },
    openGraph: {
      type,
      url: canonical,
      siteName: settings.siteName,
      title,
      description,
      locale: settings.language,
      ...(images ? { images } : {}),
      ...(type === 'article' && input.publishedTime ? { publishedTime: input.publishedTime } : {}),
      ...(type === 'article' && input.modifiedTime ? { modifiedTime: input.modifiedTime } : {})
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(twitterHandle(settings.twitterHandle)
        ? { site: twitterHandle(settings.twitterHandle) }
        : {}),
      ...(images ? { images: images.map((img) => img.url) } : {})
    }
  };
}
