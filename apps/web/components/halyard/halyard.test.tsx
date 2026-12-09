import {
  cardsBlockSchema,
  highlightsBlockSchema,
  processBlockSchema,
  teamBlockSchema,
  ctaBannerBlockSchema,
  faqBlockSchema,
  heroBlockSchema,
  leadFormBlockSchema,
  logoWallBlockSchema,
  statsBlockSchema,
  tabsBlockSchema,
  testimonialsBlockSchema
} from '@ephoenix/content';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { caseStudy, cat, service } from '@/test/catalog-fixtures';
import { renderServer } from '@/test/render-server';

vi.mock('next/link', async () => ({ default: (await import('../test-mocks')).MockLink }));
vi.mock('next/image', async () => ({ default: (await import('../test-mocks')).MockImage }));
vi.mock('@/app/actions/lead', () => ({ submitLead: vi.fn() }));

const rows = {
  testimonials: [] as object[],
  faqs: [] as object[],
  clients: [] as object[],
  stats: [] as object[],
  team: [] as object[]
};
vi.mock('@/lib/collections', () => ({
  loadTestimonials: async () => rows.testimonials,
  loadFaqs: async () => rows.faqs,
  loadClients: async () => rows.clients,
  loadStats: async () => rows.stats,
  loadTeam: async () => rows.team
}));
const known = new Set<string>();
vi.mock('@/lib/media', () => ({
  loadMediaMany: async (list: (string | null)[]) =>
    Object.fromEntries(
      list
        .filter((id): id is string => !!id && known.has(id))
        .map((id) => [
          id,
          { src: `https://cdn/${id}.webp`, width: 800, height: 600, alt: `Alt ${id}` }
        ])
    )
}));
vi.mock('@/lib/catalog/loaders', () => ({
  loadServiceCategories: async () => Object.values(cat),
  loadServices: async () => Object.values(service),
  loadCaseStudies: async () => [caseStudy]
}));

const { SplitLines } = await import('./split-lines');
const { ConsultForm } = await import('./consult-form');
const { HeroFlag } = await import('./hero-flag');
const { ClientPeekLayer, PeekLayer } = await import('./client-peek-layer');
const { LeadForm } = await import('../blocks/lead-form');
const { Thesis } = await import('./thesis');
const { Shifts, isShiftsLedger } = await import('./shifts');
const { Numbers } = await import('./numbers');
const { Clients } = await import('./clients');
const { Voices, initials } = await import('./voices');
const { Field, FIELD_COUNT } = await import('./field');
const { Sessions, sessionWhen } = await import('./sessions');
const { Report } = await import('./report');
const { Faq } = await import('./faq');
const { Contact } = await import('./contact');
const { ClientGrid } = await import('./clients');
const { LedgerRows } = await import('./rows');
const { Steps } = await import('./steps');
const { Team } = await import('./team');
const { Highlights } = await import('./prose');
const { HxNotice } = await import('./notice');
const { TabsSection } = await import('./panels');
const { HeroPanels } = await import('./hero-panels');
const { PanelsRow } = await import('./panels-row');
const { Carousel } = await import('./carousel');

/** Client components (hooks) are rendered by React itself. */
const html = (node: ReactNode) =>
  renderServer(node, [
    SplitLines,
    ConsultForm,
    LeadForm,
    HeroFlag,
    ClientPeekLayer,
    PeekLayer,
    Carousel,
    PanelsRow
  ]);

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeEach(() => {
  for (const key of Object.keys(rows) as (keyof typeof rows)[]) rows[key] = [];
  known.clear();
});

describe('Thesis (hero with messages)', () => {
  const data = heroBlockSchema.parse({
    headline: 'Empowering your digital journey',
    subline: 'Where innovation meets excellence.',
    image: ID(1),
    primaryCta: { label: 'Work with us', href: '/contact' },
    secondaryCta: { label: 'Services', href: '/services' },
    messages: ['MVPs in 8–12 weeks', '100+ projects']
  });

  it('sets the headline as the h1 on the first block, with the facts line and both buttons', async () => {
    const out = await html(<Thesis data={data} headingId='h' isFirst />);
    expect(out).toContain(
      '<h1 id="h" class="m-text-2 thesis__title">Empowering your digital journey</h1>'
    );
    expect(out).toContain('MVPs in 8–12 weeks · 100+ projects');
    expect(out).toContain('class="m-btn"');
    expect(out).toContain('class="m-btn-2"');
    expect(out).toContain('m-arrow__flow');
  });

  it('fills the screen with its photo, framed on the focal point and loaded first', async () => {
    const photo = { src: 'https://cdn/team.webp', width: 1672, height: 941, alt: 'The team' };
    const out = await html(
      <Thesis
        data={{ ...data, focal: { x: 70, y: 45 } }}
        headingId='h'
        isFirst
        media={{ [ID(1)]: photo }}
      />
    );
    expect(out).toContain('data-photo=""');
    expect(out).toContain('--thesis-focal:70% 45%');
    expect(out).toMatch(
      /<img[^>]*alt="The team"[^>]*fetchPriority="high"|<img[^>]*fetchPriority="high"[^>]*alt="The team"/
    );
    expect(out).toContain('thesis__across');
    expect(out).not.toContain('thesis__dock');
  });

  it('keeps the arrow layout when the photo cannot be found', async () => {
    const out = await html(<Thesis data={data} headingId='h' isFirst media={{}} />);
    expect(out).not.toContain('data-photo');
    expect(out).toContain('thesis__dock');
  });

  it('uses an h2 when it is not the first block', async () => {
    expect(await html(<Thesis data={data} headingId='h' isFirst={false} />)).toContain(
      '<h2 id="h"'
    );
  });
});

describe('Shifts (cards with "Replaces")', () => {
  const card = (title: string, before: string | null) => ({
    title,
    text: `${title} note.`,
    href: null,
    image: null,
    before
  });
  const base = { heading: 'Why us', intro: null, variant: 'value', columns: 2 } as const;

  it('is a ledger only when every card names the old way', () => {
    expect(isShiftsLedger(cardsBlockSchema.parse({ ...base, items: [card('A', 'X')] }))).toBe(true);
    expect(
      isShiftsLedger(cardsBlockSchema.parse({ ...base, items: [card('A', 'X'), card('B', null)] }))
    ).toBe(false);
  });

  it('strikes the old way with tape and reads "From … to …" to screen readers', async () => {
    const data = cardsBlockSchema.parse({ ...base, items: [card('Proven results', 'Promises')] });
    const out = await html(<Shifts data={data} headingId='h' />);
    expect(out).toContain('<span class="u-sr">From </span>');
    expect(out).toMatch(/shifts__word">Promises<span class="shifts__tape" aria-hidden="true">/);
    expect(out).toContain('<span class="u-sr">to </span>Proven results');
    expect(out).toContain('Proven results note.');
  });
});

describe('Numbers (stats)', () => {
  it('sets each figure after its label in a definition list, at most four columns', async () => {
    rows.stats = [
      { id: ID(1), value: '7+', label: 'Years' },
      { id: ID(2), value: '100+', label: 'Projects' }
    ];
    const out = await html(
      <Numbers data={statsBlockSchema.parse({ heading: null, statIds: [] })} headingId='h' />
    );
    expect(out).toContain('--numbers-cols:2');
    expect(out).toMatch(
      /<dt class="m-text-4 numbers__label">Years<\/dt><dd class="m-text-2 numbers__value">7\+<\/dd>/
    );
    expect(out).not.toContain('<h2');
    expect(out).not.toContain('data-layout');
  });

  it('sets the heading beside the figures, two by two, in the split layout', async () => {
    rows.stats = [1, 2, 3, 4].map((n) => ({ id: ID(n), value: `${n}0+`, label: `Label ${n}` }));
    const out = await html(
      <Numbers
        data={statsBlockSchema.parse({
          heading: 'Ten years in',
          statIds: [],
          design: { layout: 'split' }
        })}
        headingId='h'
      />
    );
    expect(out).toContain('data-layout="split"');
    expect(out).toContain('--numbers-cols:2');
    expect(out.indexOf('Ten years in')).toBeLessThan(out.indexOf('numbers__list'));
  });
});

describe('HeroPanels (hero, panels layout)', () => {
  const photo = (id: string) => ({
    src: `https://cdn/${id}.webp`,
    width: 1600,
    height: 900,
    alt: ''
  });
  const data = heroBlockSchema.parse({
    eyebrow: null,
    headline: 'Software that ships',
    highlight: null,
    subline: 'From idea to production.',
    primaryCta: { label: 'Talk to us', href: '/contact' },
    secondaryCta: null,
    image: ID(81),
    slides: [
      {
        label: 'Our work',
        headline: 'Platforms in production',
        text: 'Twenty years of them.',
        image: ID(82),
        link: { label: 'See our work', href: '/case-studies' }
      },
      { label: 'Team', headline: 'People who stay', text: null, image: ID(83) }
    ],
    design: { layout: 'panels' }
  });
  const media = { [ID(81)]: photo(ID(81)), [ID(82)]: photo(ID(82)), [ID(83)]: photo(ID(83)) };

  it('sets the hero as the first panel (the h1) and each slide as the next, closed ones inert', async () => {
    const out = await html(<HeroPanels data={data} media={media} headingId='h' isFirst />);
    expect(out).toContain('<section class="hx-panels" data-8b-section="hero-panels"');
    expect(out).toContain('<h1 id="h" class="panels__title">Software that ships</h1>');
    expect(out).toContain('<h2 class="panels__title">Platforms in production</h2>');
    expect(out.match(/<h1/g)).toHaveLength(1);
    // No eyebrow: the first panel is labelled Overview.
    expect(out).toMatch(/aria-expanded="true"[^>]*><span class="m-text-4 panels__label">Overview/);
    expect(out).toMatch(/aria-expanded="false"[^>]*><span class="m-text-4 panels__label">Our work/);
    expect(out.match(/class="panels__content"[^>]*inert=""/g)).toHaveLength(2);
    expect(out).toContain('href="/case-studies"');
    // Only the first photo is the LCP.
    expect(out.match(/<img[^>]*fetchPriority="high"/gi)).toHaveLength(1);
  });

  it('keeps the headline an h2 when the hero is not the first block', async () => {
    const out = await html(
      <HeroPanels data={{ ...data, eyebrow: 'Home' }} media={media} headingId='h' isFirst={false} />
    );
    expect(out).toContain('<h2 id="h" class="panels__title">Software that ships</h2>');
    expect(out).toContain('<h3 class="panels__title">Platforms in production</h3>');
    expect(out).toMatch(/panels__label">Home</);
  });
});

describe('Stacked cards (tabs, stack layout)', () => {
  const body = { root: { type: 'root', children: [] } };
  const image = (id: string) => ({
    src: `https://cdn/${id}.webp`,
    width: 800,
    height: 600,
    alt: `Alt ${id}`
  });

  it('shows each card with its icon or number, photo and button', async () => {
    const data = tabsBlockSchema.parse({
      eyebrow: null,
      heading: 'What we do',
      intro: null,
      items: [
        {
          label: 'Cloud',
          title: 'Cloud platforms',
          body,
          image: ID(71),
          icon: ID(72),
          link: { label: 'See cloud', href: '/services/cloud' }
        },
        { label: 'Data', title: null, body, image: null, icon: null, link: null }
      ],
      design: { layout: 'stack' }
    });
    const out = await html(
      <TabsSection
        data={data}
        headingId='h'
        media={{ [ID(71)]: image(ID(71)), [ID(72)]: image(ID(72)) }}
      />
    );
    expect(out).toContain('class="stack__card stack__card--media"');
    expect(out).toContain(`class="stack__icon" src="https://cdn/${ID(72)}.webp"`);
    expect(out).toContain('class="stack__num" aria-hidden="true">02</span>');
    expect(out).toContain('href="/services/cloud"');
    expect(out).toContain('See cloud');
    expect(out).toContain(`https://cdn/${ID(71)}.webp`);
  });
});

describe('Clients (logo_wall)', () => {
  it('runs the logos twice; the copy is hidden, without names or links', async () => {
    known.add(ID(9));
    rows.clients = [
      { id: ID(3), name: 'Acme', logo_media_id: ID(9), url: 'https://acme.example/' }
    ];
    const out = await html(
      <Clients
        data={logoWallBlockSchema.parse({ heading: 'Trusted', clientIds: [] })}
        headingId='h'
      />
    );
    expect(out).toContain('<h2 id="h" class="m-text-4 clients__title">Trusted</h2>');
    expect(out.match(/alt="Acme"/g)).toHaveLength(1);
    // The logo links once; its hidden hover card repeats the link as its button.
    expect(out.match(/href="https:\/\/acme.example\/"/g)).toHaveLength(2);
    expect(out).toContain('<ul class="clients__row" aria-hidden="true">');
    expect(out).toContain(`data-peek-for="${ID(3)}"`);
    expect(out).toMatch(/class="clientpeek__card"[^>]*hidden/);
    expect(out).toContain('Visit website');
  });
});

describe('Voices (testimonials)', () => {
  it('takes up to two initials', () => {
    expect(initials('Jon Doolen')).toBe('JD');
    expect(initials('Element Engineering Ltd')).toBe('EL');
    expect(initials('Cher')).toBe('C');
  });

  it('shows an initials plate instead of a stand-in face, then name, role and quote', async () => {
    rows.testimonials = [
      {
        id: ID(4),
        quote: 'Great work.',
        author: 'Priya Shah',
        role: 'CEO',
        company: 'Acme',
        avatar_media_id: null
      }
    ];
    const out = await html(
      <Voices
        data={testimonialsBlockSchema.parse({ heading: 'Voices', testimonialIds: [] })}
        headingId='h'
      />
    );
    expect(out).toContain('<span class="voices__initials">PS</span>');
    expect(out).not.toContain('<img');
    expect(out).toContain('CEO · Acme');
    expect(out).toContain('“Great work.”');
  });
});

describe('Field (industries)', () => {
  it('holds five torn photos, each captioned with a link to its industry', async () => {
    const image = { src: 'https://cdn/i.webp', width: 800, height: 600, alt: '' };
    const items = Array.from({ length: FIELD_COUNT }, (_, i) => ({
      key: String(i),
      name: `Industry ${i}`,
      href: `/industries/i-${i}`,
      image
    }));
    const out = await html(
      <Field
        heading='Sectors'
        statement='Deep domain expertise.'
        headingId='h'
        items={items}
        total={7}
        allHref='/industries'
      />
    );
    expect(out.match(/class="field__shard"/g)).toHaveLength(5);
    expect(out).toContain('href="/industries/i-4"');
    expect(out).toContain('Seven industries · All industries');
    expect(out).toContain('Deep domain expertise.');
  });
});

describe('Sessions (case studies)', () => {
  it('labels a strip with the first part of the industry', () => {
    expect(
      sessionWhen({
        ...caseStudy,
        facts: { ...caseStudy.facts, industry: 'Legal Services / Law Firm' }
      })
    ).toBe('Legal Services');
    expect(sessionWhen({ ...caseStudy, facts: { ...caseStudy.facts, industry: null } })).toBeNull();
  });

  it('links each strip to its case study', async () => {
    const out = await html(
      <Sessions heading='Stories' intro={null} headingId='h' caseStudies={[caseStudy]} />
    );
    expect(out).toContain(`href="/case-studies/${caseStudy.slug}"`);
    expect(out).toContain('sessions__sheet');
  });
});

describe('Report (cta_banner as a free consultation)', () => {
  it('lists the service categories and offers the short form with the banner button label', async () => {
    const data = ctaBannerBlockSchema.parse({
      heading: 'A free consultation',
      text: 'Tell us what you want to build.',
      cta: { label: 'Request it', href: '/contact' },
      secondary: null
    });
    const out = await html(<Report data={data} headingId='h' brand='Acme' />);
    const escaped = cat.ai.name.replaceAll('&', '&amp;');
    expect(out).toContain('report__chapters');
    expect(out).toContain(`<span class="m-text">${escaped}</span>`);
    for (const name of ['fullName', 'email', 'projectDetails', 'website']) {
      expect(out).toContain(`name="${name}"`);
    }
    expect(out).toContain(`value="Free consultation: ${escaped}"`);
    expect(out).toContain('Request it');
    expect(out).toContain('<span class="m-logo report__logo">Acme</span>');
  });
});

describe('Faq', () => {
  it('counts its answers in the stack and keeps native details, one open at a time', async () => {
    rows.faqs = [
      { id: ID(5), question: 'How long?', answer: 'Weeks.' },
      { id: ID(6), question: 'How much?', answer: 'It depends.' }
    ];
    const out = await html(
      <Faq data={faqBlockSchema.parse({ heading: 'Questions', faqIds: [ID(5)] })} headingId='h' />
    );
    expect(out).toMatch(/Two<br\/?>/);
    expect(out.match(/<details name="h-faq">/g)).toHaveLength(2);
  });
});

describe('Contact (lead_form)', () => {
  const data = leadFormBlockSchema.parse({
    heading: 'Talk to us',
    intro: null,
    submitLabel: 'Send',
    successMessage: 'Thanks',
    showContact: true
  });
  const contact = {
    phones: ['+91 00000 00000'],
    emails: { sales: 'hello@acme.example', careers: null },
    addressText: '1 Example Road',
    address: null
  };

  it('puts the form beside the ways to reach us, as safe links', async () => {
    const out = await html(<Contact data={data} headingId='h' contact={contact} />);
    expect(out).toContain('class="contact__form"');
    expect(out).toContain('href="mailto:hello@acme.example"');
    expect(out).toContain('href="tel:+910000000000"');
    expect(out).toContain('1 Example Road');
  });

  it('hides the details when the block turns contact off', async () => {
    const out = await html(
      <Contact data={{ ...data, showContact: false }} headingId='h' contact={contact} />
    );
    expect(out).not.toContain('mailto:');
  });

  const quote = (n: number) => ({
    id: ID(40 + n),
    quote: `Quote ${n}.`,
    author: `Person ${n}`,
    role: 'CTO',
    company: 'Acme',
    avatar_media_id: null
  });

  it('shows no quote when none is chosen (an empty list is not every quote)', async () => {
    rows.testimonials = [quote(1)];
    const out = await html(<Contact data={data} headingId='h' contact={contact} />);
    expect(out).not.toContain('contact__quote');
  });

  it('keeps one chosen quote still beside the form', async () => {
    rows.testimonials = [quote(1)];
    const out = await html(
      <Contact data={{ ...data, testimonialIds: [ID(41)] }} headingId='h' contact={contact} />
    );
    expect(out.match(/class="contact__quote"/g)).toHaveLength(1);
    expect(out).toContain('Quote 1.');
    expect(out).not.toContain('hx-carousel');
  });

  it('lets two or more quotes take turns', async () => {
    rows.testimonials = [quote(1), quote(2), quote(3)];
    const out = await html(
      <Contact
        data={{ ...data, testimonialIds: [ID(41), ID(42), ID(43)] }}
        headingId='h'
        contact={contact}
      />
    );
    expect(out).toContain('class="hx-carousel contact__quotes"');
    expect(out).toContain('aria-label="What our clients say"');
    expect(out.match(/class="contact__quote"/g)).toHaveLength(3);
    expect(out).toContain('Person 3');
  });
});

describe('Ledger rows', () => {
  it('numbers each row, links its title over the whole row and adds the photo and meta', async () => {
    const out = await html(
      <LedgerRows
        items={[
          { key: 'a', title: 'Healthcare', href: '/industries/healthcare', text: 'Care.' },
          {
            key: 'b',
            title: 'Retail',
            href: '/industries/retail',
            meta: '1 May 2026',
            image: { src: 'https://cdn/r.webp', width: 800, height: 600, alt: 'Shop' }
          }
        ]}
      />
    );
    expect(out).toContain('<span class="m-text-4 rows__num">02</span>');
    expect(out).toContain('<a href="/industries/healthcare" class="rows__link">Healthcare</a>');
    expect(out).toContain('class="rows__row rows__row--media"');
    expect(out).toContain('1 May 2026');
    expect(out).toContain('alt=""');
  });
});

describe('ClientGrid (logo_wall off the home page)', () => {
  it('shows every logo once, still, linked when the client has a URL', async () => {
    known.add(ID(9));
    rows.clients = [
      { id: ID(3), name: 'Acme', logo_media_id: ID(9), url: 'https://acme.example/' },
      { id: ID(4), name: 'Plain Co', logo_media_id: ID(8), url: null }
    ];
    const out = await html(
      <ClientGrid
        data={logoWallBlockSchema.parse({ heading: 'Clients', clientIds: [] })}
        headingId='h'
      />
    );
    expect(out).toContain('class="hx-clientgrid"');
    expect(out.match(/alt="Acme"/g)).toHaveLength(1);
    expect(out).toContain('href="https://acme.example/"');
    expect(out).toContain('<span class="m-text-4">Plain Co</span>');
    expect(out).not.toContain('aria-hidden="true"><li');
  });
});

describe('Steps (process)', () => {
  it('numbers the steps between rules with a glyph arrow', async () => {
    const data = processBlockSchema.parse({
      heading: 'How we work',
      intro: null,
      steps: [
        { title: 'Discover', text: 'We listen.' },
        { title: 'Build', text: 'We ship.' }
      ]
    });
    const out = await html(<Steps data={data} headingId='h' />);
    expect(out).toContain('>02</span>');
    expect(out).toContain('steps__glyph');
    expect(out).toContain('<h3 class="m-text-5">Build</h3>');
  });

  it("uses the editor's heading tag, size and item title tag", async () => {
    const data = processBlockSchema.parse({
      heading: 'How we work',
      headingTag: 'h3',
      headingSize: 'medium',
      itemTag: 'p',
      intro: null,
      steps: [
        { title: 'Discover', text: 'We listen.' },
        { title: 'Build', text: 'We ship.' }
      ]
    });
    const out = await html(<Steps data={data} headingId='h' />);
    expect(out).toMatch(/<h3 [^>]*data-heading-size="medium"[^>]*>How we work<\/h3>/);
    expect(out).not.toContain('<h2');
    expect(out).toContain('<p class="m-text-5">Build</p>');
  });
});

describe('Team', () => {
  it('runs the people on the voices track: torn photo, name, role, bio and LinkedIn', async () => {
    known.add(ID(7));
    rows.team = [
      {
        id: ID(1),
        name: 'Ana Example',
        role: 'CEO',
        bio: 'Builds things.',
        linkedin: 'https://www.linkedin.com/in/ana',
        photo_media_id: ID(7)
      },
      { id: ID(2), name: 'Bo Sample', role: 'CTO', bio: null, linkedin: null, photo_media_id: null }
    ];
    const out = await html(
      <Team
        data={teamBlockSchema.parse({ heading: 'Team', intro: null, memberIds: [ID(1)] })}
        headingId='h'
      />
    );
    expect(out).toContain('class="hx-voices hx-team"');
    expect(out).toContain('alt="Ana Example"');
    expect(out).toContain('<span class="voices__initials">BS</span>');
    expect(out).toContain('href="https://www.linkedin.com/in/ana"');
    expect(out).toContain('Builds things.');
  });
});

describe('Highlights', () => {
  it('lists the highlights as signals', async () => {
    const data = highlightsBlockSchema.parse({
      heading: 'Highlights',
      intro: null,
      items: [{ title: 'Fast', text: 'Weeks, not months.', href: null }]
    });
    const out = await html(<Highlights data={data} headingId='h' />);
    expect(out).toContain('class="hx-signals"');
    expect(out).toContain('Weeks, not months.');
  });
});

describe('HxNotice (404 and error)', () => {
  it('sets the code, the h1, the lead and the action on a sheet beside the arrow', async () => {
    const out = await html(
      <HxNotice id='nf' code='404' title='Page not found' lead='It moved.'>
        <a href='/'>Home</a>
      </HxNotice>
    );
    expect(out).toContain('class="hx-sheet notfound__sheet"');
    expect(out).toContain('<span class="notfound__code">404</span>');
    expect(out).toContain('<h1 id="nf" class="hx-notfound__title">Page not found</h1>');
    expect(out).toContain('m-arrow__flow');
    expect(out).toContain('<a href="/">Home</a>');
    expect(out).not.toContain('notfound__links');
  });

  it('lists places to go instead when given', async () => {
    const out = await html(
      <HxNotice
        id='nf'
        code='404'
        title='Page not found'
        lead='It moved.'
        links={[{ label: 'Services', href: '/services' }]}
        linksLabel='Or go to'
      >
        <a href='/'>Home</a>
      </HxNotice>
    );
    expect(out).toContain('aria-label="Or go to"');
    expect(out).toContain('href="/services"');
  });
});
