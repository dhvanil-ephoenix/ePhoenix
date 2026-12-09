import type { SeoAddress } from '@ephoenix/seo';
import { z } from 'zod';
import {
  siteContactSchema,
  siteSeoSchema,
  siteSocialsSchema,
  type SiteSettings,
  type SiteSocials
} from '@ephoenix/db';

/**
 * Typed views of the JSON columns of site_settings, validated with the shared schemas from
 * @ephoenix/db. A column that does not validate falls back to an empty value (and is logged), so
 * one bad edit can never break every page.
 */

export interface SiteContact {
  phones: string[];
  emails: { sales: string | null; careers: string | null };
  /** The formatted address (postalAddressSchema `formatted`), for display. */
  addressText: string | null;
  /** The address parts as schema.org PostalAddress fields, for structured data. */
  address: SeoAddress | null;
}

export type SiteSocial = SiteSocials[number];

export interface SiteSeo {
  titleTemplate: string;
  defaultDescription: string | null;
  twitterHandle: string | null;
}

const EMPTY_CONTACT: SiteContact = {
  phones: [],
  emails: { sales: null, careers: null },
  addressText: null,
  address: null
};

const DEFAULT_SEO: SiteSeo = {
  titleTemplate: '%s | {name}',
  defaultDescription: null,
  twitterHandle: null
};

function warn(column: string, issue: string | undefined) {
  console.error(
    `[site-settings] ${column} is invalid (${issue ?? 'bad shape'}); using an empty value`
  );
}

export function parseContact(raw: unknown): SiteContact {
  const parsed = siteContactSchema.safeParse(raw);
  if (!parsed.success) {
    warn('contact', parsed.error.issues[0]?.message);
    return EMPTY_CONTACT;
  }
  const { phones, emails, address } = parsed.data;
  return {
    phones,
    emails: { sales: emails.sales, careers: emails.careers },
    addressText: address.formatted || null,
    address: address.formatted
      ? {
          streetAddress: address.street,
          addressLocality: address.locality,
          addressRegion: address.region,
          postalCode: address.postal_code,
          addressCountry: address.country
        }
      : null
  };
}

export function parseSocials(raw: unknown): SiteSocial[] {
  const parsed = siteSocialsSchema.safeParse(raw);
  if (!parsed.success) {
    warn('socials', parsed.error.issues[0]?.message);
    return [];
  }
  return parsed.data;
}

export function parseSeo(raw: unknown): SiteSeo {
  const parsed = siteSeoSchema.safeParse(raw);
  if (!parsed.success) {
    warn('seo', parsed.error.issues[0]?.message);
    return DEFAULT_SEO;
  }
  return {
    titleTemplate: parsed.data.title_template,
    defaultDescription: parsed.data.default_description,
    twitterHandle: parsed.data.twitter_handle
  };
}

/** Phase 4 keys of site_settings.seo, each validated on its own so one bad value drops only itself. */
const verificationSchema = z
  .string()
  .trim()
  .regex(/^[\w-]{10,100}$/);
const llmsIntroSchema = z.string().trim().min(1).max(2000);
const indexNowKeySchema = z.string().regex(/^[a-f0-9]{32}$/);

const field = <T>(schema: z.ZodType<T>, raw: unknown, key: string): T | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const parsed = schema.safeParse((raw as Record<string, unknown>)[key]);
  return parsed.success ? parsed.data : null;
};

/** Google Search Console verification token (site_settings.seo.google_site_verification). */
export const googleSiteVerification = (seo: unknown) =>
  field(verificationSchema, seo, 'google_site_verification');
/** Intro paragraph for /llms.txt (site_settings.seo.llms_intro). */
export const llmsIntro = (seo: unknown) => field(llmsIntroSchema, seo, 'llms_intro');
/** IndexNow key: exactly 32 lower-case hex characters (site_settings.seo.indexnow_key). */
export const indexNowKey = (seo: unknown) => field(indexNowKeySchema, seo, 'indexnow_key');

export interface SiteAnalytics {
  ga4Id: string | null;
  gtmId: string | null;
}

/** GA4 measurement id (G-XXXX) and GTM container id (GTM-XXXX) from site_settings.analytics. */
export function parseAnalytics(raw: unknown): SiteAnalytics {
  return {
    ga4Id: field(z.string().regex(/^G-[A-Z0-9]{4,16}$/), raw, 'ga4_id'),
    gtmId: field(z.string().regex(/^GTM-[A-Z0-9]{4,12}$/), raw, 'gtm_id')
  };
}

const PLATFORM_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  github: 'GitHub',
  x: 'X',
  twitter: 'X',
  behance: 'Behance',
  dribbble: 'Dribbble',
  medium: 'Medium',
  clutch: 'Clutch'
};

/** Display name of a social platform key. */
export function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform.charAt(0).toUpperCase() + platform.slice(1);
}

/** Everything the shell needs from site_settings, typed and validated. */
export interface SiteData {
  name: string;
  tagline: string | null;
  description: string | null;
  contact: SiteContact;
  socials: SiteSocial[];
  seo: SiteSeo;
  logoMediaId: string | null;
  ogImageMediaId: string | null;
}

export function toSiteData(settings: SiteSettings): SiteData {
  return {
    name: settings.name,
    tagline: settings.tagline?.trim() || null,
    description: settings.description?.trim() || null,
    contact: parseContact(settings.contact),
    socials: parseSocials(settings.socials),
    seo: parseSeo(settings.seo),
    logoMediaId: settings.logo_media_id,
    ogImageMediaId: settings.og_image_media_id
  };
}
