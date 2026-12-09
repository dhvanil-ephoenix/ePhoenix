import { describe, expect, it } from 'vitest';
import { checkPage, sourceName, type Finding } from './check';

let n = 0;
const s = (
  type: string,
  data: Record<string, unknown> = {},
  extra: Record<string, unknown> = {}
) => ({
  id: `s${++n}`,
  type,
  hidden: false,
  data,
  ...extra
});
const words = (count: number, word = 'word') => Array.from({ length: count }, () => word).join(' ');
const rich = (text: string) => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] }
});

const rules = (findings: Finding[]) =>
  findings.map((f) => `${f.severity} ${f.rule} ${f.type ?? 'page'}`);
const hero = () =>
  s('hero', { headline: 'A clear promise', subline: words(20), image: 'img', headingTag: 'h1' });
const close = () => s('lead_form', { heading: 'Talk to us', intro: words(15) });

describe('checkPage: block choice', () => {
  it('flags case studies and articles typed into cards', () => {
    const cases = s('cards', {
      heading: 'Results',
      items: [1, 2, 3].map((i) => ({
        title: `Case ${i}`,
        text: words(20),
        href: `/case-studies/c${i}`
      }))
    });
    const posts = s('cards', {
      heading: 'Reading',
      items: [1, 2, 3].map((i) => ({ title: `Post ${i}`, text: words(20), href: `/blog/p${i}` }))
    });
    const found = checkPage([
      hero(),
      cases,
      s('faq', { faqIds: ['a', 'b', 'c', 'd'] }),
      posts,
      close()
    ]);
    expect(found.filter((f) => f.rule === 'block-choice').map((f) => f.message)).toEqual([
      'Case studies typed into cards.',
      'Articles typed into cards.'
    ]);
  });

  it('flags a banner with no button, and a banner about awards', () => {
    const found = checkPage([
      hero(),
      s('cta_banner', { heading: 'Ready when you are', cta: null }),
      s('faq', { faqIds: ['a', 'b', 'c', 'd'] }),
      s('cta_banner', { heading: 'Awards', cta: { label: 'See all', href: '/about' } })
    ]);
    expect(found.filter((f) => f.rule === 'block-choice').map((f) => f.position)).toEqual([2, 4]);
  });

  it('allows one testimonials section and one FAQ per page', () => {
    const t = () => s('testimonials', { testimonialIds: ['a', 'b', 'c'] });
    const found = checkPage([
      hero(),
      t(),
      s('faq', { faqIds: ['a', 'b', 'c', 'd'] }),
      t(),
      close()
    ]);
    expect(rules(found)).toContain('fix per-page testimonials');
  });
});

describe('checkPage: rhythm', () => {
  it('flags the same block twice in a row, except notes and quotes', () => {
    const card = () =>
      s('cards', { heading: 'X', items: [1, 2, 3].map(() => ({ title: 'T', text: words(20) })) });
    const note = () => s('text_media', { heading: 'Y', body: rich(words(60)) });
    expect(rules(checkPage([hero(), card(), card(), close()]))).toContain('fix repeat cards');
    expect(rules(checkPage([hero(), note(), note(), close()]))).not.toContain(
      'fix repeat text_media'
    );
  });

  it('calls a long page with no dark section or feature band flat', () => {
    const plain = [
      hero(),
      ...[1, 2, 3, 4, 5].map(() => s('text_media', { heading: 'Y', body: rich(words(60)) })),
      close()
    ];
    // Notes in a row join; break them up so the page is not flagged for repeats.
    const page = plain.map((section, i) =>
      i % 2 === 0 || section.type !== 'text_media' ? section : s('quote', { quote: words(20) })
    );
    expect(rules(checkPage(page))).toContain('fix flat page');
    const dark = page.map((section, i) =>
      i === 3 ? { ...section, data: { ...section.data, design: { tone: 'dark' } } } : section
    );
    expect(rules(checkPage(dark))).not.toContain('fix flat page');
    const strips = [
      ...page.slice(0, 3),
      s('case_studies', { caseStudyIds: ['a', 'b', 'c'] }),
      ...page.slice(3)
    ];
    expect(rules(checkPage(strips))).not.toContain('fix flat page');
  });

  it('notes two neighbours with the same chosen tone, a missing hero and a missing close', () => {
    const tint = (type: string, data: Record<string, unknown>) =>
      s(type, { ...data, design: { tone: 'tint' } });
    const found = checkPage([
      s('rich_text', { body: rich(words(100)) }),
      tint('quote', { quote: words(20) }),
      tint('faq', { faqIds: ['a', 'b', 'c', 'd'] }),
      s('rich_text', { body: rich(words(100)) })
    ]);
    expect(rules(found)).toEqual(
      expect.arrayContaining([
        'consider opening rich_text',
        'consider closing rich_text',
        'consider tone faq'
      ])
    );
  });
});

describe('checkPage: balance', () => {
  it('flags sibling items far apart in length, and items over budget', () => {
    const found = checkPage([
      hero(),
      s('accordion', {
        heading: 'Scope',
        intro: words(20),
        image: 'img',
        items: [
          { title: 'A', body: rich(words(30)) },
          { title: 'B', body: rich(words(80)) },
          { title: 'C', body: rich(words(35)) }
        ]
      }),
      close()
    ]);
    expect(rules(found)).toContain('fix uneven accordion');
  });

  it('flags a part-empty last row in a grid, not in a carousel', () => {
    const cards = (count: number, design?: object) =>
      s('cards', {
        heading: 'X',
        columns: 3,
        items: Array.from({ length: count }, () => ({ title: 'T', text: words(20) })),
        ...(design ? { design } : {})
      });
    expect(rules(checkPage([hero(), cards(4), close()]))).toContain('fix row-fill cards');
    expect(rules(checkPage([hero(), cards(6), close()]))).not.toContain('fix row-fill cards');
    expect(rules(checkPage([hero(), cards(4, { layout: 'carousel' }), close()]))).not.toContain(
      'fix row-fill cards'
    );
    const steps = (count: number) =>
      s('process', {
        heading: 'How',
        steps: Array.from({ length: count }, () => ({ title: 'T', text: words(20) })),
        design: { layout: 'columns' }
      });
    expect(rules(checkPage([hero(), steps(5), close()]))).toContain('fix row-fill process');
  });

  it('flags a split accordion with nothing beside the list, and a long intro beside a heading', () => {
    const found = checkPage([
      hero(),
      s('accordion', {
        heading: 'Scope',
        items: [1, 2, 3].map(() => ({ title: 'A', body: rich(words(40)) }))
      }),
      s('cards', {
        heading: 'X',
        intro: words(60),
        items: [1, 2, 3].map(() => ({ title: 'T', text: words(20) }))
      }),
      close()
    ]);
    expect(rules(found)).toEqual(
      expect.arrayContaining(['fix empty-side accordion', 'fix empty-side cards'])
    );
    const stacked = checkPage([
      hero(),
      s('accordion', {
        heading: 'Scope',
        items: [1, 2, 3].map(() => ({ title: 'A', body: rich(words(40)) })),
        design: { layout: 'stacked' }
      }),
      close()
    ]);
    expect(rules(stacked)).not.toContain('fix empty-side accordion');
  });

  it('flags tabs where only some have a photo, and media layouts without an image', () => {
    const found = checkPage([
      hero(),
      s('tabs', {
        heading: 'Domains',
        items: [
          { label: 'A', title: 'A', body: rich(words(50)), image: 'img' },
          { label: 'B', title: 'B', body: rich(words(50)), image: null },
          { label: 'C', title: 'C', body: rich(words(50)), image: 'img' }
        ]
      }),
      s('cta_banner', {
        heading: 'Talk to us',
        cta: { label: 'Book a call', href: '/contact' },
        design: { layout: 'media' }
      })
    ]);
    expect(rules(found)).toEqual(
      expect.arrayContaining(['fix uneven tabs', 'fix empty-side cta_banner'])
    );
  });

  it('flags figures beside a heading without a heading or four figures, and cards for anything but articles', () => {
    const found = checkPage([
      hero(),
      s('stats', { heading: null, statIds: ['a', 'b', 'c', 'd'], design: { layout: 'split' } }),
      s('stats', {
        heading: 'Ten years in',
        statIds: ['a', 'b', 'c'],
        design: { layout: 'split' }
      }),
      s('collection_grid', {
        heading: 'Industries',
        collection: 'industries',
        limit: 4,
        design: { layout: 'cards' }
      }),
      close()
    ]);
    expect(rules(found).filter((r) => r.includes('empty-side stats'))).toEqual([
      'fix empty-side stats',
      'fix empty-side stats'
    ]);
    expect(rules(found)).toContain('consider block-choice collection_grid');
    const fine = checkPage([
      hero(),
      s('stats', {
        heading: 'Ten years in',
        statIds: ['a', 'b', 'c', 'd'],
        design: { layout: 'split', tone: 'dark' }
      }),
      s('collection_grid', {
        heading: 'Insights',
        collection: 'posts',
        limit: 4,
        design: { layout: 'cards' }
      }),
      close()
    ]);
    expect(rules(fine).filter((r) => /stats|collection_grid/.test(r))).toEqual([]);
  });

  it('asks for a recommended way of working when there are three or more', () => {
    const model = (name: string, recommended = false) => ({
      name,
      tagline: 'A short line',
      bestFor: 'Teams that know what they need',
      points: ['One', 'Two', 'Three'],
      link: null,
      recommended
    });
    const page = (recommended: boolean) =>
      checkPage([
        hero(),
        s('engagement', {
          heading: 'Ways to work',
          models: [model('Fixed'), model('Flexible', recommended), model('Team')]
        }),
        close()
      ]);
    expect(rules(page(false))).toContain('consider block-choice engagement');
    expect(rules(page(true))).not.toContain('consider block-choice engagement');
  });

  it('flags offices without a position and more than one headquarters', () => {
    const office = (city: string, kind: string, pinned: boolean) => ({
      city,
      country: 'Somewhere',
      kind,
      address: null,
      phone: null,
      email: null,
      lat: pinned ? 10 : null,
      lng: pinned ? 20 : null
    });
    const page = (offices: object[]) =>
      checkPage([hero(), s('offices', { heading: 'Where we are', offices }), close()]);
    const found = rules(page([office('A', 'hq', true), office('B', 'hq', false)]));
    expect(found).toContain('consider missing offices');
    expect(found).toContain('consider block-choice offices');
    const fine = rules(page([office('A', 'hq', true), office('B', 'office', true)]));
    expect(fine.filter((r) => r.endsWith(' offices'))).toEqual([]);
  });

  it('flags tech stack groups of very different sizes', () => {
    const group = (name: string, tools: number) => ({
      name,
      icon: null,
      summary: null,
      tools: Array.from({ length: tools }, (_, i) => `${name} ${i}`)
    });
    const page = (sizes: number[]) =>
      checkPage([
        hero(),
        s('tech_stack', {
          heading: 'Our stack',
          groups: sizes.map((n, i) => group(`Group ${i}`, n))
        }),
        close()
      ]);
    expect(rules(page([3, 12, 8]))).toContain('consider uneven tech_stack');
    expect(rules(page([6, 10, 8]))).not.toContain('consider uneven tech_stack');
  });

  it('flags stacked cards without photos or too many, and a gallery of articles', () => {
    const tab = (n: number, image: string | null) => ({
      label: `Tab ${n}`,
      title: null,
      body: { type: 'doc', content: [] },
      image,
      icon: null,
      link: null
    });
    const found = checkPage([
      hero(),
      s('tabs', {
        heading: 'What we do',
        items: [tab(1, 'img'), tab(2, null), ...[3, 4, 5, 6, 7].map((n) => tab(n, 'img'))],
        design: { layout: 'stack' }
      }),
      s('collection_grid', {
        heading: 'Reading',
        collection: 'posts',
        limit: 6,
        design: { layout: 'gallery' }
      }),
      close()
    ]);
    expect(rules(found)).toContain('fix empty-side tabs');
    expect(rules(found)).toContain('consider budget tabs');
    expect(rules(found)).toContain('consider block-choice collection_grid');
    const fine = checkPage([
      hero(),
      s('tabs', {
        heading: 'What we do',
        items: [1, 2, 3, 4].map((n) => tab(n, 'img')),
        design: { layout: 'stack' }
      }),
      s('collection_grid', {
        heading: 'Industries',
        collection: 'industries',
        limit: null,
        design: { layout: 'gallery' }
      }),
      close()
    ]);
    expect(
      rules(fine).filter((r) => /(empty-side|block-choice|budget) (tabs|collection_grid)/.test(r))
    ).toEqual([]);
  });

  it('flags a showcase with too few or too many case studies', () => {
    const showcase = (data: object) =>
      rules(
        checkPage([
          hero(),
          s('case_studies', { heading: 'Work', design: { layout: 'showcase' }, ...data }),
          close()
        ])
      ).filter((r) => r.endsWith('case_studies'));
    expect(showcase({ caseStudyIds: ['a', 'b'], limit: 6 })).toContain(
      'consider budget case_studies'
    );
    expect(showcase({ caseStudyIds: [], limit: 8 })).toContain('consider budget case_studies');
    expect(showcase({ caseStudyIds: ['a', 'b', 'c', 'd'], limit: 12 })).not.toContain(
      'consider budget case_studies'
    );
    expect(showcase({ caseStudyIds: [], limit: 4 })).not.toContain('consider budget case_studies');
  });

  it('flags photo panels without enough panels, an eyebrow or even headlines', () => {
    const slide = (headline: string) => ({
      label: 'Work',
      headline,
      text: null,
      image: 'img',
      focal: null,
      link: null
    });
    const panels = (data: object) =>
      checkPage([
        s('hero', {
          headline: 'A clear promise',
          subline: words(20),
          image: 'img',
          headingTag: 'h1',
          design: { layout: 'panels' },
          ...data
        }),
        close()
      ]);
    expect(rules(panels({ eyebrow: null, slides: [slide('Short')] }))).toEqual(
      expect.arrayContaining(['fix missing hero', 'consider missing hero'])
    );
    const uneven = panels({
      eyebrow: 'Home',
      slides: [slide('A'), slide('A headline that runs a good deal longer than the others do')]
    });
    expect(rules(uneven)).toContain('consider uneven hero');
    const fine = panels({
      eyebrow: 'Home',
      headline: 'Software that ships',
      slides: [slide('Platforms in production'), slide('Teams that stay')]
    });
    expect(rules(fine).filter((r) => /(missing|uneven) hero/.test(r))).toEqual([]);
  });

  it('flags text far over its budget as a fix, and just over as a judgement', () => {
    const long = checkPage([
      hero(),
      s('text_media', { heading: 'Y', body: rich(words(260)) }),
      close()
    ]);
    const over = checkPage([
      hero(),
      s('text_media', { heading: 'Y', body: rich(words(160)) }),
      close()
    ]);
    expect(rules(long)).toContain('fix budget text_media');
    expect(rules(over)).toContain('consider budget text_media');
  });

  it('flags a collection section with no entries', () => {
    expect(
      rules(checkPage([hero(), s('testimonials', { testimonialIds: [] }), close()]))
    ).toContain('fix budget testimonials');
  });
});

describe('checkPage: headings and text', () => {
  it('flags a second h1 and a skipped level', () => {
    const found = checkPage([
      hero(),
      s('text_media', { heading: 'Again', headingTag: 'h1', body: rich(words(60)) }),
      s('cards', {
        heading: 'X',
        itemTag: 'h4',
        items: [1, 2, 3].map(() => ({ title: 'T', text: words(20) }))
      }),
      close()
    ]);
    expect(found.filter((f) => f.rule === 'headings' && f.severity === 'fix')).toHaveLength(2);
  });

  it("flags the source site's name anywhere in the text, and placeholders", () => {
    const found = checkPage(
      [
        hero(),
        s('text_media', { heading: 'Why Acmeware works', body: rich(words(60)) }),
        s('faq', {
          heading: 'Questions',
          intro: 'Lorem ipsum dolor',
          faqIds: ['a', 'b', 'c', 'd']
        }),
        close()
      ],
      { sourceUrl: 'https://www.acmeware.co.uk/industries/x/' }
    );
    expect(rules(found)).toEqual(
      expect.arrayContaining(['fix source-name text_media', 'fix placeholder faq'])
    );
  });

  it('reads the site name from an address', () => {
    expect(sourceName('https://www.acmeware.com/a/b')).toBe('acmeware');
    expect(sourceName('https://acmeware.co.uk')).toBe('acmeware');
    expect(sourceName('https://blog.acmeware.io/x')).toBe('acmeware');
    expect(sourceName('not a url')).toBeNull();
    expect(sourceName(null)).toBeNull();
  });

  it('skips hidden sections', () => {
    const card = () =>
      s('cards', { heading: 'X', items: [1, 2, 3].map(() => ({ title: 'T', text: words(20) })) });
    expect(rules(checkPage([hero(), card(), { ...card(), hidden: true }, close()]))).not.toContain(
      'fix repeat cards'
    );
  });
});

describe('checkPage on a page rebuilt section by section from another site', () => {
  // The shape of a real draft that went wrong, with neutral text.
  const page = [
    hero(),
    s('jump_nav', { design: { layout: 'bar' } }),
    s('text_media', {
      heading: 'What you get',
      body: rich(words(150)),
      design: { navLabel: 'What we offer' }
    }),
    s('cards', {
      heading: 'What is included',
      columns: 3,
      items: [40, 30, 50].map((w) => ({ title: 'T', text: words(w) }))
    }),
    s('testimonials', {
      heading: 'Customer feedback',
      testimonialIds: ['a', 'b'],
      design: { layout: 'carousel' }
    }),
    s('cta_banner', {
      heading: 'Streamline your operations',
      cta: { label: 'Contact us', href: '/contact' },
      image: 'img',
      design: { layout: 'media' }
    }),
    s('process', {
      heading: 'How we help',
      steps: [45, 38, 36, 36].map((w) => ({ title: 'T', text: words(w) })),
      design: { layout: 'columns' }
    }),
    s('accordion', {
      heading: 'Scope',
      intro: words(40),
      image: 'img',
      items: [77, 41, 61, 37].map((w) => ({ title: 'A', body: rich(words(w)) }))
    }),
    s('tabs', {
      heading: 'Domains',
      items: [77, 80, 94, 62, 72, 58].map((w) => ({ label: 'L', title: 'T', body: rich(words(w)) }))
    }),
    s('cards', {
      heading: 'Successes',
      items: [1, 2, 3].map((i) => ({ title: 'T', text: words(20), href: `/case-studies/c${i}` }))
    }),
    s('cta_banner', {
      heading: 'Awards',
      text: words(10),
      cta: { label: 'View all', href: '/about' },
      design: { tone: 'tint', layout: 'band' }
    }),
    s('cards', {
      heading: 'Insights',
      items: Array.from({ length: 8 }, (_, i) => ({
        title: 'Post',
        text: '',
        href: `/blog/p${i}`
      })),
      design: { layout: 'carousel' }
    }),
    s('faq', { heading: 'FAQs', faqIds: ['a', 'b', 'c'] }),
    s('lead_form', { heading: 'Learn how', intro: words(20) }),
    s('testimonials', {
      heading: 'What our customers say',
      testimonialIds: ['c', 'd', 'e'],
      design: { layout: 'carousel' }
    })
  ];

  it('finds every problem the draft had', () => {
    const found = rules(checkPage(page));
    expect(found).toEqual(
      expect.arrayContaining([
        'fix block-choice cards', // case studies and articles typed into cards
        'fix block-choice cta_banner', // the awards banner
        'fix per-page testimonials', // a second testimonials section
        'fix flat page', // no dark section, no feature band
        'fix uneven accordion', // one item far longer than the rest
        'consider budget text_media', // a long intro
        'consider closing testimonials', // ends on quotes, not a call to action
        'consider length page' // 15 sections
      ])
    );
    expect(found.filter((f) => f === 'fix block-choice cards')).toHaveLength(2);
  });
});
