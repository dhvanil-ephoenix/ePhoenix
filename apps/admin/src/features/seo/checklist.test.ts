import { describe, expect, it } from 'vitest';
import { headingOutline } from '@ephoenix/content';
import { contentRefs, seoChecklist, type SeoInput } from './checklist';

const outlineOf = (...sections: object[]) =>
  headingOutline({
    title: 'Cloud consulting',
    sections: sections.map((data, i) => ({ id: `s${i}`, ...data }))
  });

const MEDIA = '00000000-0000-4000-8000-0000000000aa';
const base: SeoInput = {
  title: 'Cloud consulting',
  searchTitle: 'Cloud consulting services | Example',
  description:
    'We plan, migrate and run cloud platforms for growing companies, with clear costs and no lock-in.',
  noindex: false,
  hasShareImage: true,
  outline: outlineOf(
    { type: 'hero', data: { headline: 'Cloud consulting' } },
    { type: 'cards', data: { heading: 'What we do', items: [{ title: 'Plan' }] } }
  ),
  mediaIds: [MEDIA],
  mediaWithAlt: new Set([MEDIA]),
  internalLinks: ['/contact'],
  brokenLinks: [],
  words: 400
};

describe('seoChecklist', () => {
  it('scores a good page 100', () => {
    const { items, score } = seoChecklist(base);
    expect(score).toBe(100);
    expect(items.every((i) => i.status === 'pass')).toBe(true);
  });

  it('flags the usual problems', () => {
    const { items, score } = seoChecklist({
      ...base,
      searchTitle: 'x'.repeat(70),
      description: null,
      outline: outlineOf(
        { type: 'hero', data: { headline: 'One' } },
        { type: 'cards', data: { heading: 'Two', headingTag: 'h1', items: [] } },
        { type: 'process', data: { heading: 'Deep', headingTag: 'h4', steps: [] } }
      ),
      mediaWithAlt: new Set(),
      brokenLinks: ['/gone'],
      hasShareImage: false,
      words: 50,
      noindex: true
    });
    const status = Object.fromEntries(items.map((i) => [i.id, i.status]));
    expect(status).toEqual({
      title: 'warn',
      description: 'fail',
      h1: 'fail',
      outline: 'warn',
      alt: 'fail',
      links: 'fail',
      og: 'warn',
      length: 'warn',
      noindex: 'warn'
    });
    expect(score).toBeLessThan(40);
  });
});

describe('heading checks', () => {
  it('names the H1 and passes a page that steps down one level at a time', () => {
    const { items } = seoChecklist(base);
    expect(items.find((i) => i.id === 'h1')?.detail).toBe('“Cloud consulting” is the H1.');
    expect(items.find((i) => i.id === 'outline')?.status).toBe('pass');
  });

  it('fails a page without an H1 and points at the first skipped level', () => {
    const { items } = seoChecklist({
      ...base,
      outline: outlineOf(
        { type: 'hero', data: { headline: 'Top', headingTag: 'h2' } },
        { type: 'cards', data: { heading: 'Cards', headingTag: 'h4', items: [] } }
      )
    });
    expect(items.find((i) => i.id === 'h1')?.status).toBe('fail');
    expect(items.find((i) => i.id === 'outline')?.detail).toBe(
      'H2 → H4 at “Cards”: go down one level at a time.'
    );
  });
});

describe('contentRefs', () => {
  it('collects links, media and words from sections and rich text', () => {
    const sections = [
      {
        id: 'x',
        type: 'hero',
        data: { headline: 'Two words', image: MEDIA, primaryCta: { label: 'Go', href: '/contact' } }
      },
      {
        id: 'y',
        type: 'rich_text',
        data: {
          body: {
            root: {
              type: 'root',
              children: [
                { type: 'paragraph', children: [{ type: 'text', text: 'Three more words' }] }
              ]
            }
          }
        }
      },
      { id: 'z', type: 'cta_banner', data: { cta: { label: 'Out', href: 'https://example.com' } } }
    ];
    const refs = contentRefs(sections);
    expect(refs.links).toEqual(['/contact']);
    expect(refs.media).toEqual([MEDIA]);
    expect(refs.words).toBeGreaterThanOrEqual(5);
  });
});
