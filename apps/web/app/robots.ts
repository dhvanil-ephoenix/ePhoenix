import { getSiteUrl } from '@ephoenix/seo';
import type { MetadataRoute } from 'next';
import { isProductionSite } from '@/lib/site-config';

/** Production: allow everything and point to the sitemap index. Any other deployment: disallow all. */
export default function robots(): MetadataRoute.Robots {
  if (!isProductionSite()) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  const siteUrl = getSiteUrl();
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl
  };
}
