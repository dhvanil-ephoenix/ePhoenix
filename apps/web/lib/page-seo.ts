import type { PageSection } from '@/components/blocks/sections';
import type { WebPageNodeInput } from '@ephoenix/seo';
import { isMainlyFaq } from '@/components/blocks/sections';

type WebPageType = NonNullable<WebPageNodeInput['type']>;

/** Paths whose page has a specialised schema.org type. */
const TYPE_BY_PATH: Readonly<Record<string, WebPageType>> = {
  '/about': 'AboutPage',
  '/contact': 'ContactPage'
};

/** schema.org type of a page: AboutPage/ContactPage by path, FAQPage when mostly FAQs, else WebPage. */
export function webPageTypeFor(path: string, sections: readonly PageSection[]): WebPageType {
  return TYPE_BY_PATH[path] ?? (isMainlyFaq(sections) ? 'FAQPage' : 'WebPage');
}

/** URL path of the generated social image for a page path ('/og' for home, '/og/about', ...). */
export function ogImagePath(path: string): string {
  return path === '/' ? '/og' : `/og${path}`;
}

/** Faq ids of every rendered FAQ block, in page order. */
export function faqIdsOf(sections: readonly PageSection[]): string[] {
  return sections.flatMap((section) => (section.type === 'faq' ? section.data.faqIds : []));
}
