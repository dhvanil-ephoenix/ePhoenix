/** An image the SEO builders can reference (logo, social preview, page image). */
export interface SeoImage {
  /** Absolute URL, or a path resolved against the site origin. */
  url: string;
  width?: number | null;
  height?: number | null;
  alt?: string | null;
}

/** Site-wide SEO settings, normalised from site_settings by the app. */
export interface SeoSettings {
  siteName: string;
  /** Bare origin without trailing slash, from NEXT_PUBLIC_SITE_URL. */
  siteUrl: string;
  /** Title template with `%s` (or `{title}`) for the page title and optional `{name}`. */
  titleTemplate: string;
  defaultDescription: string;
  /** Twitter/X handle with or without the leading @, or null. */
  twitterHandle: string | null;
  /** Default social preview image, or null. */
  defaultImage: SeoImage | null;
  /** False on preview/staging deployments: every page gets noindex. */
  indexable: boolean;
  /** BCP 47 language of the site. */
  language: string;
}

/** Postal address for the Organization node. */
export interface SeoAddress {
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  postalCode?: string | null;
  addressCountry?: string | null;
}

/** The organisation behind the site, normalised from site_settings. */
export interface SeoOrganization {
  name: string;
  siteUrl: string;
  description?: string | null;
  logo?: SeoImage | null;
  image?: SeoImage | null;
  address?: SeoAddress | null;
  telephones: string[];
  emails: { sales?: string | null; careers?: string | null };
  /** Profile URLs (LinkedIn, Instagram, ...). */
  sameAs: string[];
}
