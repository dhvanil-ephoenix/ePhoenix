import type { Metadata } from 'next';
import { CmsPage, cmsPageMetadata } from '@/components/cms-page';
import { HxPageTitle } from '@/components/halyard/head';
import { JsonLd } from '@/components/json-ld';
import { PageReady } from '@/components/motion-kit';
import { getPage } from '@/lib/pages';
import { pageJsonLd, pageMetadata } from '@/lib/seo';
import { getSettings } from '@/lib/site-settings';

export async function generateMetadata(): Promise<Metadata> {
  return (await cmsPageMetadata('/')) ?? pageMetadata({ path: '/' });
}

/** The home page from the page builder; until one is published, a minimal shell. */
export default async function HomePage() {
  if (await getPage('/')) return <CmsPage path='/' />;

  const settings = await getSettings();
  return (
    <main id='main' tabIndex={-1}>
      <JsonLd
        data={await pageJsonLd({
          path: '/',
          description: settings.description ?? settings.tagline
        })}
      />
      <HxPageTitle title={settings.name} />
      {settings.tagline ? (
        <section className='hx-richtext' aria-label={settings.name}>
          <p className='m-text-6 hx-prose'>{settings.tagline}</p>
        </section>
      ) : null}
      <PageReady />
    </main>
  );
}
