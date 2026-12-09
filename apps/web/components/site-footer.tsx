import { currentYear } from '@/lib/copyright';
import { getGlobalValue } from '@/lib/globals';
import { loadMedia } from '@/lib/media';
import { toSiteData } from '@/lib/site-data';
import { getSettings } from '@/lib/site-settings';
import { Footer } from './footer';

/** Loads the footer global, site contact data and the logo, then renders the footer. */
export async function SiteFooter() {
  const [settings, footer, year] = await Promise.all([
    getSettings(),
    getGlobalValue('footer'),
    currentYear()
  ]);
  const site = toSiteData(settings);
  const logo = await loadMedia(settings.logo_media_id);
  return (
    <Footer
      siteName={site.name}
      footer={footer}
      contact={site.contact}
      socials={site.socials}
      year={year}
      logo={logo}
    />
  );
}
