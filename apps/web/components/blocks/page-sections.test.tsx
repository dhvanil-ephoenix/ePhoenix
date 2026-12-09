import { describe, expect, it, vi } from 'vitest';
import { doc, paragraph, text } from '@/test/fixtures';
import { renderServer } from '@/test/render-server';

vi.mock('next/link', async () => ({ default: (await import('../test-mocks')).MockLink }));
vi.mock('next/image', async () => ({ default: (await import('../test-mocks')).MockImage }));
vi.mock('@/lib/media', () => ({ loadMediaMany: async () => ({}) }));
vi.mock('@/lib/site-settings', () => ({ getSettings: async () => ({}) }));
vi.mock('@/lib/collections', () => ({ loadFaqs: async () => [] }));
vi.mock('./catalog-blocks', () => ({ CaseStudiesSection: () => null, CollectionGrid: () => null }));

const { PageSections } = await import('./page-sections');
const { renderableSections } = await import('./sections');
const { SplitLines } = await import('../halyard/split-lines');
const { Carousel } = await import('../halyard/carousel');
const { Tabs } = await import('../halyard/tabs');
const { PanelsRow } = await import('../halyard/panels-row');
const { HeroFlag } = await import('../halyard/hero-flag');
const { JumpNav } = await import('../halyard/jump-nav');
const { OfficeMap } = await import('../halyard/office-map');

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const hero = (id: string) => ({
  id,
  type: 'hero',
  hidden: false,
  data: {
    headline: 'Inner page',
    subline: 'The lead.',
    image: ID(9),
    eyebrow: null,
    highlight: null,
    primaryCta: { label: 'Talk to us', href: '/contact' },
    secondaryCta: null,
    messages: []
  }
});
const cards = (id: string, heading: string) => ({
  id,
  type: 'cards',
  hidden: false,
  data: {
    eyebrow: null,
    heading,
    intro: null,
    variant: 'problem',
    columns: 3,
    items: [{ title: `${heading} item`, text: 'Text', href: '/x', image: null, before: null }]
  }
});
const notes = (id: string, heading: string) => ({
  id,
  type: 'text_media',
  hidden: false,
  data: { heading, body: doc(paragraph(text(`${heading} body.`))), image: null, imageSide: 'right' }
});
const quote = (id: string) => ({
  id,
  type: 'quote',
  hidden: false,
  data: { quote: 'Garbage in, garbage out.', attribution: 'An engineer' }
});
const richText = (id: string) => ({
  id,
  type: 'rich_text',
  hidden: false,
  data: { body: doc(paragraph(text('Legal words.'))) }
});

/** The Halyard section classes of the rendered sections, in order. */
const scenes = (out: string) => [...out.matchAll(/<section class="(hx-[a-z]+)/g)].map((m) => m[1]);

const render = async (raw: object[]) =>
  renderServer(<PageSections sections={renderableSections(raw, () => undefined)} path='/x' />, [
    SplitLines,
    Carousel,
    Tabs,
    JumpNav,
    PanelsRow,
    HeroFlag,
    OfficeMap
  ]);

describe('PageSections', () => {
  it('renders the inner-page blocks as their Halyard sections, in order', async () => {
    const out = await render([
      hero(ID(1)),
      cards(ID(2), 'Problems'),
      notes(ID(3), 'First note'),
      notes(ID(4), 'Second note'),
      quote(ID(5)),
      richText(ID(6))
    ]);
    expect(scenes(out)).toEqual([
      'hx-pagehead',
      'hx-index',
      'hx-notes',
      'hx-notes',
      'hx-quote',
      'hx-richtext'
    ]);
  });

  it('makes a hero without messages the page head: the h1, the lead and the pill', async () => {
    const out = await render([hero(ID(1))]);
    expect(out).toMatch(/<h1 id="[^"]+" class="pagehead__title">Inner page<\/h1>/);
    expect(out).toContain('The lead.');
    expect(out).toContain('class="m-btn"');
    expect(out).toContain('m-arrow__flow');
  });

  it('numbers cards and marks the problem variant, linking a card with an arrow', async () => {
    const out = await render([cards(ID(2), 'Problems')]);
    expect(out).toContain('data-variant="problem"');
    expect(out).toContain('>01</span>');
    // The arrow stays with the title's last word, so it never wraps onto a line of its own.
    expect(out).toMatch(
      /<a href="\/x" class="index__link">Problems <span class="index__tail">item<span class="m-arrow index__glyph"/
    );
  });

  it('sets a note heading beside its text and a quote with its attribution', async () => {
    const out = await render([notes(ID(3), 'First note'), quote(ID(5))]);
    expect(out).toMatch(/<h2 id="[^"]+" class="m-text-5 notes__title">First note<\/h2>/);
    expect(out).toContain('First note body.');
    expect(out).toContain('<p>“Garbage in, garbage out.”</p>');
    expect(out).toContain('<figcaption class="m-text-4 quote__by">An engineer</figcaption>');
  });

  it('adds no wrapper to a section without design options', async () => {
    const out = await render([cards(ID(2), 'Problems')]);
    expect(out).not.toContain('hx-block');
    expect(out).toContain('<div class="hx-sheet" data-tone="a"><section class="hx-index"');
  });

  it('wraps a section with its spacing, heading layout, layout and a unique anchor', async () => {
    const design = (d: object) => (section: { data: object }) => ({
      ...section,
      data: { ...section.data, design: d }
    });
    const out = await render([
      design({ spacing: 'compact', head: 'stacked', layout: 'carousel', navLabel: 'What we do' })(
        cards(ID(2), 'First')
      ),
      design({ navLabel: 'What we do', tone: 'dark' })(cards(ID(3), 'Second'))
    ]);
    expect(out).toContain(
      '<div class="hx-block" id="what-we-do" data-spacing="compact" data-head="stacked" data-layout="carousel"><section class="hx-index"'
    );
    expect(out).toContain(
      '<div class="hx-sheet" data-tone="dark"><div class="hx-block" id="what-we-do-2">'
    );
  });

  describe('layouts', () => {
    const withLayout = (section: { data: object }, layout: string) => ({
      ...section,
      data: { ...section.data, design: { layout } }
    });
    const process = (id: string) => ({
      id,
      type: 'process',
      hidden: false,
      data: {
        heading: 'How we work',
        intro: null,
        steps: [
          { title: 'Discover', text: 'Talk.' },
          { title: 'Build', text: 'Ship.' }
        ]
      }
    });
    const highlights = (id: string) => ({
      id,
      type: 'highlights',
      hidden: false,
      data: {
        heading: 'Why us',
        intro: null,
        items: [
          { title: 'Fast', text: 'Weeks, not months.', href: null },
          { title: 'Senior', text: 'No juniors.', href: null }
        ]
      }
    });
    const cta = (id: string, layout: string) => ({
      id,
      type: 'cta_banner',
      hidden: false,
      data: {
        heading: 'Ready to start?',
        text: 'Tell us about it.',
        cta: { label: 'Talk to us', href: '/contact' },
        secondary: null,
        image: null,
        design: { layout }
      }
    });

    it('sets cards in a carousel, one slide per card', async () => {
      const out = await render([withLayout(cards(ID(2), 'Benefits'), 'carousel')]);
      expect(out).toContain('data-layout="carousel"');
      expect(out).toContain('aria-roledescription="carousel"');
      expect(out).toMatch(/class="carousel__slide index__cell"[^>]*aria-label="1 of 1"/);
    });

    it("puts a card's text behind its title in the expand layout, one open at a time", async () => {
      const out = await render([withLayout(cards(ID(2), 'Benefits'), 'expand')]);
      expect(out).toMatch(/<details name="s-[^"]+-cards" class="m-disclose index__disclose">/);
      expect(out).toMatch(/<summary class="m-disclose__summary">.*Benefits item.*<\/summary>/);
      expect(out).toContain('Read more');
    });

    it('sets process steps and highlights as columns', async () => {
      const out = await render([
        withLayout(process(ID(2)), 'columns'),
        withLayout(highlights(ID(3)), 'columns')
      ]);
      expect(out).toMatch(/<section class="hx-steps"[^>]*data-layout="columns"/);
      expect(scenes(out)).toEqual(['hx-steps', 'hx-index']);
      expect(out).toContain('Weeks, not months.');
    });

    it('makes a call to action a slim band, without the consultation form', async () => {
      const out = await render([cta(ID(2), 'band')]);
      expect(out).toMatch(/<section class="hx-cta"[^>]*data-layout="band"/);
      expect(out).toContain('Talk to us');
      expect(out).not.toContain('hx-report');
    });

    it('sets an aside call to action beside the section before it, on its sheet', async () => {
      const out = await render([cards(ID(2), 'Benefits'), cta(ID(3), 'aside')]);
      expect(out).toMatch(
        /<div class="hx-sheet" data-tone="a"><div class="hx-pair"><section class="hx-index".*<section class="hx-cta"[^>]*data-layout="aside"/
      );
      expect(out.match(/class="hx-sheet"/g)).toHaveLength(1);
    });
  });

  it('renders the hero as photo panels in the panels layout, on no sheet', async () => {
    const slide = (label: string) => ({ label, headline: label, text: null, image: ID(8) });
    const base = hero(ID(1));
    const out = await render([
      {
        ...base,
        data: { ...base.data, slides: [slide('Work'), slide('Team')], design: { layout: 'panels' } }
      },
      cards(ID(2), 'Benefits')
    ]);
    expect(out).toMatch(/^<div class="hx-block" data-layout="panels"><section class="hx-panels"/);
    expect(out).not.toContain('hx-pagehead');
    expect(out.match(/class="panels__toggle"/g)).toHaveLength(3);
  });

  describe('new blocks', () => {
    const body = (words: string) => doc(paragraph(text(words)));
    const tabs = (id: string) => ({
      id,
      type: 'tabs',
      hidden: false,
      data: {
        eyebrow: 'Industries',
        heading: 'Who we build for',
        intro: null,
        items: [
          { label: 'Finance', title: 'Banking', body: body('Ledgers.'), image: null },
          { label: 'Health', title: null, body: body('Records.'), image: null }
        ],
        design: { layout: 'vertical', navLabel: 'Industries' }
      }
    });
    const accordion = (id: string) => ({
      id,
      type: 'accordion',
      hidden: false,
      data: {
        eyebrow: null,
        heading: 'Technologies',
        intro: null,
        image: null,
        firstOpen: true,
        items: [
          { title: 'Cloud', body: body('AWS and Azure.') },
          { title: 'Data', body: body('Pipelines.') }
        ]
      }
    });
    const comparison = (id: string) => ({
      id,
      type: 'comparison',
      hidden: false,
      data: {
        eyebrow: null,
        heading: 'Product vs project',
        intro: null,
        columnA: 'Project',
        columnB: 'Product',
        columnC: null,
        highlight: 'b',
        rows: [{ label: 'Focus', a: 'Scope', b: 'Outcomes', c: null }],
        design: { navLabel: 'Compare' }
      }
    });
    const jumpNav = (id: string, layout: string) => ({
      id,
      type: 'jump_nav',
      hidden: false,
      data: { label: null, cta: { label: 'Talk to us', href: '/contact' }, design: { layout } }
    });

    it('renders tabs with every panel in the page, the first shown', async () => {
      const out = await render([tabs(ID(2))]);
      expect(out).toContain('<section class="hx-tabsblock"');
      expect(out).toContain('aria-orientation="vertical"');
      expect(out).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Finance</);
      expect(out).toContain('Ledgers.');
      expect(out).toContain('Records.');
      expect(out).toMatch(/<h3 class="m-text-5 tabsblock__title">Banking<\/h3>/);
    });

    it('renders tabs as stacked cards in the stack layout, every card in the page', async () => {
      const section = tabs(ID(2));
      const out = await render([
        { ...section, data: { ...section.data, design: { layout: 'stack' } } }
      ]);
      expect(out).toContain('<section class="hx-stack" data-8b-section="tabs" data-layout="stack"');
      expect(out).not.toContain('role="tab"');
      expect(out.match(/class="stack__card"/g)).toHaveLength(2);
      // The label sits over a title; without a title the label is the title.
      expect(out).toMatch(
        /stack__label">Finance<\/span>.*<h3 class="m-text-6 stack__title">Banking<\/h3>/
      );
      expect(out).toContain('<h3 class="m-text-6 stack__title">Health</h3>');
      expect(out).toContain('--stack-i:1');
    });

    it('renders accordion items as disclosures, the first open, one open at a time', async () => {
      const out = await render([accordion(ID(3))]);
      expect(out).toContain('data-layout="split"');
      // They share one name, so opening one closes the others; the name is the section's own.
      const names = [...out.matchAll(/<details name="([^"]+)" class="m-disclose"/g)].map(
        (m) => m[1]
      );
      expect(names).toHaveLength(2);
      expect(new Set(names).size).toBe(1);
      expect(names[0]).toMatch(/^s-.+-items$/);
      expect(out).toMatch(/<details name="[^"]+" class="m-disclose" open="">/);
    });

    it('renders a comparison as a table, the stand-out column marked', async () => {
      const out = await render([comparison(ID(4))]);
      expect(out).toContain('<table class="compare__table" data-cols="2">');
      expect(out).toContain(
        '<th scope="col"><span class="visually-hidden">Product vs project</span></th>'
      );
      expect(out).toMatch(/<th scope="col" class="m-text-4" data-highlight="">Product<\/th>/);
      expect(out).toMatch(/<th scope="row" class="m-text-5">Focus<\/th>/);
      expect(out).toContain('data-label="Product" data-highlight="">Outcomes</td>');
    });

    it('lists the labelled sections after a jump-nav and rails them beside it', async () => {
      const out = await render([
        hero(ID(1)),
        jumpNav(ID(5), 'rail'),
        tabs(ID(2)),
        accordion(ID(3)),
        comparison(ID(4))
      ]);
      expect(out).toMatch(
        /<div class="hx-railed"><div class="railed__nav"><nav class="hx-jumpnav" data-layout="rail" aria-label="On this page">/
      );
      const links = [...out.matchAll(/class="jumpnav__link" data-anchor="([^"]+)"/g)].map(
        (m) => m[1]
      );
      expect(links).toEqual(['industries', 'compare']);
      expect(out).toMatch(
        /<div class="railed__main">.*id="industries".*hx-accordion.*id="compare"/
      );
      expect(out.indexOf('hx-pagehead')).toBeLessThan(out.indexOf('hx-railed'));
    });

    it('sets a jump-nav bar on the ground, with no rail', async () => {
      const out = await render([jumpNav(ID(5), 'bar'), tabs(ID(2))]);
      expect(out).not.toContain('hx-railed');
      expect(out).toMatch(
        /^<div class="hx-block" data-layout="bar"><nav class="hx-jumpnav" data-layout="bar"/
      );
    });
  });
  it('marks every section for the visual editor when asked, and none otherwise', async () => {
    const raw = [
      hero(ID(1)),
      {
        id: ID(2),
        type: 'statement',
        hidden: false,
        data: { statement: 'We ship.', highlight: null, source: null, link: null }
      }
    ];
    const marked = await renderServer(
      <PageSections sections={renderableSections(raw, () => undefined)} path='/x' markSections />,
      [SplitLines, Carousel, Tabs, JumpNav, PanelsRow, HeroFlag, OfficeMap]
    );
    expect(marked.match(/data-edit-section="/g)).toHaveLength(2);
    expect(marked).toContain(
      `<div class="hx-block" data-edit-section="${ID(2)}" data-edit-label="Big statement">`
    );
    expect(await render(raw)).not.toContain('data-edit-section');
  });

  describe('reference blocks', () => {
    const statement = (id: string, highlight: string | null) => ({
      id,
      type: 'statement',
      hidden: false,
      data: {
        eyebrow: 'In numbers',
        statement: 'Teams ship 40% faster in their first quarter.',
        highlight,
        source: 'Recent projects',
        link: { label: 'See how', href: '/work' }
      }
    });
    const engagement = (id: string) => ({
      id,
      type: 'engagement',
      hidden: false,
      data: {
        eyebrow: null,
        heading: 'Ways to work',
        intro: null,
        itemTag: 'h4',
        models: [
          {
            name: 'Fixed price',
            tagline: 'A set scope',
            bestFor: 'Clear projects',
            points: ['Clear budget', 'Agreed milestones'],
            link: null,
            recommended: false
          },
          {
            name: 'Dedicated team',
            tagline: null,
            bestFor: null,
            points: [],
            link: { label: 'Talk to us', href: '/contact' },
            recommended: true
          }
        ]
      }
    });

    it('renders a statement word by word, the highlighted words marked', async () => {
      const out = await render([statement(ID(1), '40% faster')]);
      expect(scenes(out)).toEqual(['hx-statement']);
      expect(out).toContain('<p class="statement__text" style="--n:8">');
      expect(out).toContain(
        '<mark class="statement__mark"><span class="statement__word" style="--w:2">40%</span> <span class="statement__word" style="--w:3">faster</span></mark>'
      );
      expect(out).toContain('<p class="m-text-6 statement__source">Recent projects</p>');
      expect(out).toContain('href="/work"');
    });

    it('renders a statement without a highlight as plain words', async () => {
      const out = await render([statement(ID(1), null)]);
      expect(out).not.toContain('<mark');
      expect(out).toContain('<span class="statement__word" style="--w:7">quarter.</span>');
    });

    it('renders a tech stack as tabs of tool chips, every panel in the page', async () => {
      const out = await render([
        {
          id: ID(3),
          type: 'tech_stack',
          hidden: false,
          data: {
            eyebrow: null,
            heading: 'Our stack',
            intro: null,
            groups: [
              { name: 'Cloud', icon: null, summary: 'Where it runs', tools: ['AWS', 'Azure'] },
              { name: 'Data', icon: null, summary: null, tools: ['PostgreSQL'] }
            ]
          }
        }
      ]);
      expect(scenes(out)).toEqual(['hx-techstack']);
      expect(out).toContain('<div class="hx-tabs techstack__tabs" data-orientation="horizontal">');
      expect(out.match(/role="tab"/g)).toHaveLength(2);
      expect(out).toContain('<span class="techstack__count" aria-hidden="true">2</span>');
      expect(out).toContain('<li class="techstack__chip" style="--c:1">Azure</li>');
      expect(out).toContain('<p class="m-text-6 techstack__summary">Where it runs</p>');
      expect(out).toMatch(/role="tabpanel"[^>]*hidden=""/);
      expect(out).toContain('PostgreSQL');
    });

    it('renders offices as cards under a dotted map, a pin for each office with a position', async () => {
      const office = (city: string, kind: string, lat: number | null, lng: number | null) => ({
        city,
        country: 'Somewhere',
        kind,
        address: '1 Example Street\nSecond line',
        phone: '+44 (20) 0000-0000',
        email: 'hello@example.com',
        lat,
        lng
      });
      const out = await render([
        {
          id: ID(5),
          type: 'offices',
          hidden: false,
          data: {
            eyebrow: null,
            heading: 'Where we are',
            intro: null,
            offices: [office('London', 'hq', 51.5, -0.1), office('Pune', 'delivery', null, null)]
          }
        }
      ]);
      expect(scenes(out)).toEqual(['hx-offices']);
      expect(out).toContain('<div class="offices__map" aria-hidden="true">');
      expect(out.match(/class="offices__pin"/g)).toHaveLength(1);
      expect(out).toMatch(
        /class="offices__pin" data-office="0" data-kind="hq" style="left:49\.9\d*%;top:2[34]\.\d+%;--p:0"/
      );
      expect(out).toContain('<p class="m-text-4 offices__kind">Delivery centre</p>');
      expect(out).toContain('<h3 class="m-text-5 offices__city">Pune</h3>');
      expect(out).toContain('href="tel:+442000000000"');
      expect(out).toContain('href="mailto:hello@example.com"');
    });

    it('leaves the map out when no office has a position', async () => {
      const out = await render([
        {
          id: ID(6),
          type: 'offices',
          hidden: false,
          data: {
            heading: 'Where we are',
            offices: [{ city: 'Pune', country: 'India', kind: 'office' }]
          }
        }
      ]);
      expect(out).not.toContain('offices__map');
      expect(out).toContain('offices__card');
    });

    it('renders ways of working as cards, the recommended one tagged', async () => {
      const out = await render([engagement(ID(2))]);
      expect(scenes(out)).toEqual(['hx-engage']);
      expect(out).toContain('<ul class="engage__list" style="--engage-count:2">');
      expect(out).toContain('<h4 class="m-text-5 engage__name">Fixed price</h4>');
      expect(out).toMatch(/<li class="engage__card" data-recommended="" style="--engage-i:1">/);
      expect(out.match(/engage__badge/g)).toHaveLength(1);
      expect(out).toContain('<li>Agreed milestones</li>');
      expect(out).toContain('Best for</span>Clear projects');
      expect(out).toContain('href="/contact"');
    });
  });
});
