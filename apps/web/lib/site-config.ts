import { z } from 'zod';

/** The site is English only (BCP 47). */
export const SITE_LANGUAGE = 'en';

const siteEnvSchema = z.enum(['production', 'preview', 'development']).catch('development');

/**
 * Deployment kind from NEXT_PUBLIC_SITE_ENV. Anything other than exactly "production" is treated
 * as non-production, so a missing or mistyped value can never make a staging site indexable.
 */
export function getSiteEnv(): z.infer<typeof siteEnvSchema> {
  return siteEnvSchema.parse(process.env.NEXT_PUBLIC_SITE_ENV);
}

export function isProductionSite(): boolean {
  return getSiteEnv() === 'production';
}
