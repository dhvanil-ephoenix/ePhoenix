import { describe, expect, it } from 'vitest';
import { headingOutline, outlineProblems } from './outline';

const section = (type: string, data: object, extra: object = {}) => ({
  id: `${type}-id`,
  type,
  hidden: false,
  data,
  ...extra
});
const heading = (tag: string, text: string) => ({
  type: 'heading',
  tag,
  children: [{ type: 'text', text }]
});
const richText = (...children: unknown[]) => ({ root: { type: 'root', children } });
const tags = (outline: { tag: string }[]) => outline.map((entry) => entry.tag).join(' ');

describe('headingOutline', () => {
  it('makes a leading hero the h1, then sections h2 and items h3', () => {
    const outline = headingOutline({
      title: 'About',
      sections: [
        section('hero', { headline: 'We build' }),
        section('cards', { heading: 'What we do', items: [{ title: 'Apps' }, { title: 'AI' }] }),
        section('rich_text', { body: richText(heading('h3', 'Detail'), heading('h5', 'Fine')) })
      ]
    });
    expect(tags(outline)).toBe('h1 h2 h3 h3 h3 h5');
    expect(outline[0]).toEqual({ tag: 'h1', level: 1, text: 'We build', sectionId: 'hero-id' });
  });

  it('uses the page title as the h1 when the page does not start with a hero', () => {
    const outline = headingOutline({
      title: 'Privacy',
      sections: [section('faq', { heading: 'Questions' }), section('hero', { headline: 'Later' })]
    });
    expect(outline.map((e) => `${e.tag}:${e.text}`)).toEqual([
      'h1:Privacy',
      'h2:Questions',
      'h2:Later'
    ]);
  });

  it("follows the editor's tags, drops paragraphs, and skips hidden or empty headings", () => {
    const outline = headingOutline({
      title: 'x',
      sections: [
        section('hero', { headline: 'Top', headingTag: '' }),
        section('process', {
          heading: 'Steps',
          headingTag: 'h3',
          itemTag: 'p',
          steps: [{ title: 'One' }]
        }),
        section('stats', { heading: 'Numbers', headingTag: 'p' }),
        section('faq', { heading: null }),
        section('team', { heading: 'Hidden' }, { hidden: true })
      ]
    });
    expect(outline.map((e) => `${e.tag}:${e.text}`)).toEqual(['h1:Top', 'h3:Steps']);
  });
});

describe('outlineProblems', () => {
  it('counts h1s and finds skipped levels', () => {
    const outline = headingOutline({
      title: 'x',
      sections: [
        section('hero', { headline: 'Top' }),
        section('cards', { heading: 'A', headingTag: 'h1', items: [] }),
        section('process', { heading: 'B', headingTag: 'h4', steps: [] })
      ]
    });
    const problems = outlineProblems(outline);
    expect(problems.h1Count).toBe(2);
    expect(problems.skips).toEqual([{ from: 'h1', to: 'h4', text: 'B', sectionId: 'process-id' }]);
  });

  it('is clean for a well-ordered page', () => {
    const outline = headingOutline({
      title: 'x',
      sections: [
        section('hero', { headline: 'Top' }),
        section('highlights', { heading: 'Why', items: [{ title: 'Fast' }] })
      ]
    });
    expect(outlineProblems(outline)).toEqual({ h1Count: 1, skips: [] });
  });
});

describe('headingOutline of a custom section', () => {
  it('lists its heading elements, card titles and text headings in reading order', () => {
    const el = (data: object) => ({ id: crypto.randomUUID(), ...data });
    const outline = headingOutline({
      title: 'Landing',
      sections: [
        section('custom', {
          rows: [
            {
              columns: [
                { elements: [el({ type: 'heading', tag: 'h2', text: 'Our offer' })] },
                {
                  elements: [
                    el({ type: 'heading', tag: 'p', text: 'Not a heading' }),
                    el({ type: 'text', body: richText(heading('h3', 'In detail')) })
                  ]
                }
              ]
            },
            {
              columns: [
                {
                  elements: [
                    el({
                      type: 'cards',
                      titleTag: null,
                      items: [{ title: 'Fast' }, { title: 'Safe' }]
                    })
                  ]
                }
              ]
            }
          ]
        })
      ]
    });
    expect(outline.map((e) => `${e.tag}:${e.text}`)).toEqual([
      'h1:Landing',
      'h2:Our offer',
      'h3:In detail',
      'h3:Fast',
      'h3:Safe'
    ]);
  });
});

describe('headingOutline of a shared section', () => {
  const shared = (templateId: string, extra: object = {}) =>
    section('shared_section', { templateId }, { id: 'shared-id', ...extra });
  const templates = new Map<string, unknown>([
    ['t-cards', section('cards', { heading: 'Our work', items: [{ title: 'Apps' }] })],
    ['t-hero', section('hero', { headline: 'Shared hero' })],
    ['t-hidden', section('faq', { heading: 'Hidden FAQ' }, { hidden: true })]
  ]);

  it("adds the template's headings in place, under the shared section's id", () => {
    const outline = headingOutline({
      title: 'About',
      sections: [
        section('faq', { heading: 'Before' }),
        shared('t-cards'),
        section('faq', { heading: 'After' })
      ],
      templates
    });
    expect(outline.map((e) => `${e.tag}:${e.text}`)).toEqual([
      'h1:About',
      'h2:Before',
      'h2:Our work',
      'h3:Apps',
      'h2:After'
    ]);
    expect(outline[2]?.sectionId).toBe('shared-id');
  });

  it('makes a template that starts the page with a hero the h1', () => {
    const outline = headingOutline({ title: 'About', sections: [shared('t-hero')], templates });
    expect(outline.map((e) => `${e.tag}:${e.text}`)).toEqual(['h1:Shared hero']);
  });

  it('adds nothing for a missing template, a hidden shared section or a hidden template', () => {
    for (const sections of [
      [shared('t-gone')],
      [shared('t-cards', { hidden: true })],
      [shared('t-hidden')]
    ]) {
      expect(headingOutline({ title: 'About', sections, templates })).toEqual([
        { tag: 'h1', level: 1, text: 'About', sectionId: null }
      ]);
    }
    expect(tags(headingOutline({ title: 'About', sections: [shared('t-cards')] }))).toBe('h1');
  });
});
