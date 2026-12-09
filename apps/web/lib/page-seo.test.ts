import { describe, expect, it } from 'vitest';
import { renderableSections } from '@/components/blocks/sections';
import { ids } from '@/test/fixtures';
import { faqIdsOf, ogImagePath, webPageTypeFor } from './page-seo';

const sections = (types: string[]) =>
  renderableSections(
    types.map((type, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index + 1}`,
      type,
      hidden: false,
      data:
        type === 'faq'
          ? { heading: null, intro: null, faqIds: [ids.faq1, ids.faq2] }
          : { quote: 'Q', attribution: null }
    })),
    () => {}
  );

describe('webPageTypeFor', () => {
  it('uses AboutPage and ContactPage by path', () => {
    expect(webPageTypeFor('/about', sections(['faq']))).toBe('AboutPage');
    expect(webPageTypeFor('/contact', [])).toBe('ContactPage');
  });
  it('is FAQPage when FAQ blocks dominate, otherwise WebPage', () => {
    expect(webPageTypeFor('/help', sections(['faq', 'quote']))).toBe('FAQPage');
    expect(webPageTypeFor('/help', sections(['faq', 'quote', 'quote']))).toBe('WebPage');
  });
});

describe('ogImagePath', () => {
  it('maps a page path to its generated image', () => {
    expect(ogImagePath('/')).toBe('/og');
    expect(ogImagePath('/services/cloud')).toBe('/og/services/cloud');
  });
});

describe('faqIdsOf', () => {
  it('collects the FAQ ids of rendered FAQ blocks in order', () => {
    expect(faqIdsOf(sections(['quote', 'faq']))).toEqual([ids.faq1, ids.faq2]);
  });
});
