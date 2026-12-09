import type { Metadata } from 'next';
import { ButtonLink } from '@/components/halyard/art';
import { HxNotice } from '@/components/halyard/notice';
import { PageReady } from '@/components/motion-kit';
import { getGlobalValue } from '@/lib/globals';
import { uiText } from '@/lib/ui-text';

export const metadata: Metadata = {
  title: uiText.notFoundTitle,
  robots: { index: false, follow: true }
};

/**
 * Shared 404 page, inside the site header and footer: the theme's notice with the header's main
 * pages as places to go instead.
 */
export default async function NotFound() {
  const nav = await getGlobalValue('header_nav').catch(() => null);
  const links = (nav?.items ?? [])
    .filter((item): item is typeof item & { href: string } => Boolean(item.href))
    .map((item) => ({ label: item.label, href: item.href }));
  return (
    <main id='main' tabIndex={-1}>
      <HxNotice
        id='not-found-title'
        code='404'
        title={uiText.notFoundTitle}
        lead={uiText.notFoundText}
        links={links}
        linksLabel={uiText.notFoundLinks}
      >
        <ButtonLink href='/'>{uiText.backHome}</ButtonLink>
        <ButtonLink href='/contact' variant='outline'>
          {uiText.contactUs}
        </ButtonLink>
      </HxNotice>
      <PageReady />
    </main>
  );
}
