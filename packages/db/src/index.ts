import { pageTag } from '@ephoenix/content';
import { z } from 'zod';
import type { Tables } from './database.types';

export type { Database, Json, Tables, TablesInsert, TablesUpdate } from './database.types';

/** The single site_settings row (identity, contact, socials, SEO, theme, logo). */
export type SiteSettings = Tables<'site_settings'>;
/** A row of the media library. */
export type Media = Tables<'media'>;
export type Redirect = Pick<Tables<'redirects'>, 'source_path' | 'target_path' | 'status'>;
export type PublishQueueItem = Tables<'publish_queue'>;
export type PageRow = Tables<'pages'>;
export type TestimonialRow = Tables<'testimonials'>;
export type FaqRow = Tables<'faqs'>;
export type ClientRow = Tables<'clients'>;
export type StatRow = Tables<'stats'>;
export type TeamMemberRow = Tables<'team_members'>;
export type AuthorRow = Tables<'authors'>;
export type Revision = Tables<'revisions'>;

/** The role stored on an admins row. */
export type AdminRole = 'owner' | 'editor';
export const ADMIN_ROLES = ['owner', 'editor'] as const satisfies readonly AdminRole[];

/** What publish_queue can hold. */
export type EntityType =
  | 'site_settings'
  | 'global'
  | 'redirect'
  | 'page'
  | 'testimonial'
  | 'faq'
  | 'client'
  | 'stat'
  | 'team_member'
  | 'author'
  | 'service_category'
  | 'service'
  | 'industry'
  | 'case_study'
  | 'post'
  | 'tag'
  | 'section_template';
export type QueueStatus = 'draft' | 'scheduled' | 'published' | 'discarded';

/** One open draft returned to the public site in preview mode. */
export interface PreviewDraft {
  entity_type: string;
  entity_key: string;
  payload: unknown;
}

/** The entity key of the settings singleton in publish_queue. */
export const SITE_SETTINGS_KEY = 'singleton';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

const hex = (label: string) => z.string().regex(HEX_COLOR, `${label} must be a #rrggbb hex colour`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .nullable()
    .transform((v) => (v ? v : null));

/**
 * Brand colours stored in site_settings.theme. Strict #rrggbb so they can be
 * written into CSS custom properties without escaping. The font is set in
 * the web app's code, not here.
 */
export const siteThemeSchema = z.object({
  primary: hex('primary'),
  secondary: hex('secondary'),
  dark: hex('dark'),
  tint: hex('tint')
});
export type SiteTheme = z.infer<typeof siteThemeSchema>;

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** One line for display: "Street, City, Region 380015, India". */
export function formatAddress(address: {
  street: string | null;
  locality: string | null;
  region: string | null;
  postal_code: string | null;
  country: string | null;
}): string | null {
  const regionLine = [address.region, address.postal_code].filter(Boolean).join(' ');
  let country: string | null = null;
  if (address.country) {
    try {
      country = countryNames.of(address.country) ?? address.country;
    } catch {
      country = address.country;
    }
  }
  const line = [address.street, address.locality, regionLine, country].filter(Boolean).join(', ');
  return line || null;
}

/**
 * site_settings.contact.address: structured for schema.org PostalAddress,
 * plus `formatted`, always recomputed from the parts (never edited).
 */
export const postalAddressSchema = z
  .object({
    street: optionalText(200, 'Street'),
    locality: optionalText(100, 'City'),
    region: optionalText(100, 'State / region'),
    postal_code: optionalText(20, 'Postal code'),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Country is a two-letter ISO code such as IN')
      .nullable()
      .or(z.literal('').transform(() => null))
  })
  .transform((address) => ({ ...address, formatted: formatAddress(address) }));
export type PostalAddress = z.infer<typeof postalAddressSchema>;

/** site_settings.contact */
export const siteContactSchema = z.object({
  phones: z
    .array(z.string().trim().regex(PHONE, 'Enter a phone number (digits, spaces, + and - only)'))
    .max(5, 'At most 5 phone numbers'),
  emails: z.object({
    sales: z.email('Enter a valid sales email').nullable(),
    careers: z.email('Enter a valid careers email').nullable()
  }),
  address: postalAddressSchema
});
export type SiteContact = z.infer<typeof siteContactSchema>;

/** site_settings.socials */
export const siteSocialsSchema = z
  .array(
    z.object({
      platform: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9-]{2,30}$/, 'Platform is a short name such as linkedin'),
      url: z.url({ protocol: /^https$/, error: 'Use a full https:// link' }).max(500)
    })
  )
  .max(10, 'At most 10 social links');
export type SiteSocials = z.infer<typeof siteSocialsSchema>;

const optionalToken = (pattern: RegExp, message: string) =>
  z
    .union([z.string().trim().regex(pattern, message), z.literal('')])
    .nullish()
    .transform((v) => v || null);

/** site_settings.analytics */
export const siteAnalyticsSchema = z.object({
  ga4_id: optionalToken(/^G-[A-Z0-9]{4,16}$/, 'The GA4 id looks like G-XXXXXXXXXX'),
  gtm_id: optionalToken(/^GTM-[A-Z0-9]{4,12}$/, 'The GTM id looks like GTM-XXXXXXX')
});
export type SiteAnalytics = z.infer<typeof siteAnalyticsSchema>;

/** site_settings.seo */
export const siteSeoSchema = z.object({
  title_template: z
    .string()
    .trim()
    .min(2)
    .max(80, 'Title template must be 80 characters or fewer')
    .refine((v) => v.includes('%s'), 'The title template must contain %s (the page title)'),
  default_description: optionalText(300, 'Default description'),
  twitter_handle: z
    .string()
    .trim()
    .regex(/^@?[A-Za-z0-9_]{1,15}$/, 'Enter an X / Twitter handle such as @example')
    .nullable()
    .or(z.literal('').transform(() => null)),
  google_site_verification: optionalToken(
    /^[A-Za-z0-9_-]{10,100}$/,
    'Paste only the token from the Search Console meta tag (letters, digits, - and _)'
  ),
  llms_intro: z
    .string()
    .trim()
    .max(2000, 'The llms.txt intro must be 2000 characters or fewer')
    .nullish()
    .transform((v) => v || null),
  indexnow_key: optionalToken(/^[a-f0-9]{32}$/, 'The IndexNow key is 32 lower-case hex characters')
});
export type SiteSeo = z.infer<typeof siteSeoSchema>;

/**
 * A site_settings draft as save_draft('site_settings', 'singleton', …)
 * stores it. The database repeats the key checks when the draft is saved
 * and again when it is published.
 */
export const siteSettingsDraftSchema = z.object({
  name: z.string().trim().min(1, 'Site name is required').max(120),
  tagline: optionalText(200, 'Tagline'),
  description: optionalText(500, 'Description'),
  contact: siteContactSchema,
  socials: siteSocialsSchema,
  seo: siteSeoSchema,
  theme: siteThemeSchema,
  analytics: siteAnalyticsSchema.default({ ga4_id: null, gtm_id: null }),
  lead_recipient: z
    .union([z.email('Enter a valid email for new leads'), z.literal('')])
    .nullish()
    .transform((v) => v || null),
  logo_media_id: z.uuid().nullable(),
  og_image_media_id: z.uuid().nullable()
});
export type SiteSettingsDraft = z.infer<typeof siteSettingsDraftSchema>;

/** A redirect draft (entity key = source_path). */
export const redirectDraftSchema = z.object({
  target_path: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/(?!\/)[a-z0-9\-/]*$/, 'Use a site path such as /services'),
  status: z.union([z.literal(301), z.literal(308)])
});
export type RedirectDraft = z.infer<typeof redirectDraftSchema>;

const COLLECTION_TAGS = {
  testimonial: 'testimonials',
  faq: 'faqs',
  client: 'clients',
  stat: 'stats',
  team_member: 'team',
  author: 'authors',
  service_category: 'service-categories',
  service: 'services',
  industry: 'industries',
  case_study: 'case-studies',
  post: 'posts',
  tag: 'tags',
  section_template: 'section-templates'
} as const;

/**
 * Cache tags the public site drops after a publish (mirrors _apply_entity in
 * SQL). A page needs its path: `page:home` for `/`, `page:a:b` for `/a/b`.
 */
export function cacheTagsFor(
  entityType: EntityType,
  entityKey: string,
  pagePath?: string
): string[] {
  switch (entityType) {
    case 'site_settings':
      return ['site-settings'];
    case 'global':
      return [`global:${entityKey}`];
    case 'redirect':
      return ['redirects'];
    case 'page':
      return pagePath ? ['pages', pageTag(pagePath)] : ['pages'];
    default:
      return [COLLECTION_TAGS[entityType]];
  }
}
