import type { ArticleNode, PageExtract, Section as ExtractSection } from '../types.ts';
import {
  faqIdsFor,
  richText,
  type BuildContext,
  type Link,
  type NavGroup,
  type PageInput,
  type RichBlock,
  type Section
} from './build.ts';
import { stableId } from './ids.ts';

/* Builders for the catalogue: service categories, services, industries, case studies, posts and
 * the four listing pages. Pure functions over the extracted pages. */

export interface Seo {
  title: string | null;
  description: string | null;
  og_image_media_id: string | null;
  noindex: boolean;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sort: number;
  published: boolean;
}
export interface ServiceRow {
  id: string;
  slug: string;
  category_id: string;
  title: string;
  summary: string;
  seo: Seo;
  sections: Section[];
  industry_ids: string[];
  sort: number;
  published: boolean;
}
export interface IndustryRow {
  id: string;
  slug: string;
  name: string;
  summary: string;
  seo: Seo;
  sections: Section[];
  sort: number;
  published: boolean;
}
export interface CaseStudyRow {
  id: string;
  slug: string;
  title: string;
  client_name: string | null;
  summary: string;
  cover_media_id: string | null;
  facts: {
    duration: string | null;
    industry: string | null;
    services: string | null;
    technologies: string[];
  };
  sections: Section[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: Seo;
  published: boolean;
}
export interface PostRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_media_id: string | null;
  author_id: string | null;
  body: ReturnType<typeof richText>;
  tag_ids: string[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: Seo;
  published: boolean;
}

/* ── Helpers ────────────────────────────────────────────────────────────── */

export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const atWord = cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40));
  return `${atWord.replace(/[\s,;:.-]+$/, '')}…`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '');
}

function seoFor(p: PageExtract): Seo {
  return {
    title: p.meta.title ? clip(p.meta.title.replace(/\s*\|.*$/, ''), 70) : null,
    description: p.meta.description ? clip(p.meta.description, 160) : null,
    og_image_media_id: null,
    noindex: false
  };
}

function summaryFor(p: PageExtract): string {
  return clip(p.meta.description ?? p.sections[0]?.intro[0] ?? p.h1 ?? p.path, 300);
}

function pagesUnder(ctx: BuildContext, prefix: string): PageExtract[] {
  return [...ctx.pages.values()]
    .filter((p) => p.path.startsWith(prefix) && p.path.split('/').length === 3)
    .toSorted((a, b) => a.path.localeCompare(b.path));
}

function slugOf(p: PageExtract): string {
  return p.path.split('/')[2] ?? '';
}

function block(owner: string, index: number, type: string, data: Record<string, unknown>): Section {
  return { id: stableId('section', `${owner}#${index}:${type}`), type, hidden: false, data };
}

/** Link label for a path from the header navigation (e.g. the concise service name). */
function navLabel(groups: NavGroup[], items: Link[], path: string): string | null {
  for (const g of groups) for (const l of g.links) if (l.href === path) return l.label;
  return items.find((l) => l.href === path)?.label ?? null;
}

/** A generated photo when it was uploaded, else the site-wide hero photo. */
function heroKey(ctx: BuildContext, key: string): string {
  return ctx.media(key) ? key : ctx.supplements.hero.image;
}

/** Joins short list-like entries as sentences, so imported bullets never run together. */
export function sentences(parts: string[]): string {
  return parts
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => (/[.!?:…]$/.test(x) ? x : `${x}.`))
    .join(' ');
}

const isStep = (title: string) => /^step\s*\d+/i.test(title);

/**
 * Turns a page's extracted sections (after the first, which becomes the hero) into blocks:
 * repeated items → cards or process, prose → text_media, FAQs → faq, everything clipped to the
 * block limits. Empty sections are skipped.
 */
export function sectionsFor(ctx: BuildContext, p: PageExtract, heroImageKey: string): Section[] {
  const owner = p.path;
  const out: Section[] = [];
  const first = p.sections[0];
  // The live inner pages all open on the same decorative pattern, so the caller chooses the hero
  // image (category or industry photo); the page's own image is only a fallback.
  const heroImage =
    ctx.media(heroImageKey) ?? (first?.images[0] && ctx.media(first.images[0].src)) ?? null;
  if (!heroImage) throw new Error(`${p.path}: no hero image`);
  out.push(
    block(owner, 0, 'hero', {
      eyebrow: null,
      headline: clip(p.h1 ?? p.meta.title ?? '', 120),
      highlight: null,
      subline: first?.intro[0] ? clip(first.intro[0], 300) : null,
      primaryCta: ctx.supplements.hero.primaryCta,
      secondaryCta: null,
      image: heroImage,
      focal: null,
      messages: [],
      proof: []
    })
  );

  let faqDone = false;
  p.sections.slice(1).forEach((s: ExtractSection, i) => {
    const index = i + 1;
    const heading = s.heading ? clip(s.heading, 120) : null;
    if (/faq|question/i.test(heading ?? '') && p.faqs.length > 0) {
      if (!faqDone) {
        out.push(
          block(owner, index, 'faq', {
            heading,
            intro: s.intro[0] ?? null,
            faqIds: faqIdsFor(p).slice(0, 20)
          })
        );
        faqDone = true;
      }
      return;
    }
    // The live pages repeat the contact form and testimonials inside <main>; those come from the
    // shared blocks, never from page content.
    const chrome = [ctx.supplements.leadForm.heading, ctx.supplements.selectors.testimonials];
    if ([s.heading, ...s.items.map((it) => it.title)].some((x) => x && chrome.includes(x))) return;
    const items = s.items.filter((it) => it.title.trim() !== '' && !/^0\+?$/.test(it.title));
    if (items.length >= 2 && items.filter((it) => isStep(it.title)).length >= items.length / 2) {
      const steps = items
        .filter((it) => !isStep(it.title) || it.text.length > 0)
        .map((it) => ({
          title: clip(isStep(it.title) && it.text[0] ? it.text[0] : it.title, 80),
          text: clip((isStep(it.title) ? it.text.slice(1) : it.text).join(' ') || it.title, 400)
        }));
      const unique = steps
        .filter((st, k) => steps.findIndex((x) => x.title === st.title) === k)
        .slice(0, 8);
      if (unique.length >= 2) {
        out.push(
          block(owner, index, 'process', {
            heading: heading ?? clip(items[0]?.title ?? '', 120),
            intro: s.intro[0] ?? null,
            steps: unique
          })
        );
        return;
      }
    }
    const untitled = items.filter((it) => it.text.length === 0).length;
    if (items.length >= 2 && untitled >= items.length / 2) {
      // Mostly bare titles (pillars, checklists): a list reads better than cards with no body.
      const listHeading = heading ?? clip(items[0]?.title ?? p.h1 ?? '', 120);
      const bare = items.filter((it) => it.title !== listHeading).map((it) => clip(it.title, 300));
      out.push(
        block(owner, index, 'text_media', {
          heading: listHeading,
          body: richText([
            ...s.intro.slice(0, 4).map((x) => ({ p: clip(x, 1200) })),
            { ul: bare.slice(0, 20) }
          ]),
          image: s.images[0] ? ctx.media(s.images[0].src) : null,
          imageSide: index % 2 === 0 ? 'left' : 'right'
        })
      );
      return;
    }
    if (items.length >= 2) {
      // A leading item without text is the section's own heading (common on the live pages).
      const [lead, ...rest] = items;
      const titled = !heading && lead && lead.text.length === 0 ? rest : items;
      const cardHeading =
        heading ?? (titled === rest ? lead?.title : null) ?? clip(p.h1 ?? '', 120);
      const cards = titled.slice(0, 12).map((it) => ({
        title: clip(it.title, 80),
        text: clip(sentences(it.text) || it.title, 400),
        href: it.href && it.href.startsWith('/') ? it.href : null,
        image: null
      }));
      if (cards.length >= 1) {
        const variant = /who|for you|ideal|built for/i.test(cardHeading)
          ? 'persona'
          : index === 1
            ? 'problem'
            : 'capability';
        out.push(
          block(owner, index, 'cards', {
            eyebrow: null,
            heading: clip(cardHeading, 120),
            intro: s.intro[0] ? clip(s.intro[0], 400) : null,
            variant,
            columns: cards.length % 3 === 0 ? 3 : cards.length === 4 ? 2 : 3,
            items: cards
          })
        );
        return;
      }
    }
    const isQuote = (x: string) => /^[“"].{8,}[”"]$/.test(x.trim());
    const allText = [...s.intro, ...items.flatMap((it) => [it.title, ...it.text])].filter(Boolean);
    const paragraphs = allText.filter((x) => !isQuote(x));
    const quotes = allText.filter(isQuote);
    const lists = s.lists.filter((l) => l.length > 0);
    if (paragraphs.length === 0 && lists.length === 0) return;
    const textHeading = heading ?? (items[0]?.title ? clip(items[0].title, 120) : null);
    if (!textHeading) return;
    out.push(
      block(owner, index, 'text_media', {
        heading: textHeading,
        body: richText([
          ...paragraphs
            .filter((t) => t !== textHeading)
            .slice(0, 12)
            .map((t) => ({ p: clip(t, 1200) })),
          ...lists.slice(0, 3).map((l) => ({ ul: l.slice(0, 20).map((x) => clip(x, 300)) }))
        ]),
        image: s.images[0] ? ctx.media(s.images[0].src) : null,
        imageSide: index % 2 === 0 ? 'left' : 'right'
      })
    );
    quotes.slice(0, 2).forEach((q, k) => {
      out.push(
        block(owner, index * 10 + k + 1, 'quote', {
          quote: clip(q.replace(/^[“"]|[”"]$/g, ''), 400),
          attribution: null
        })
      );
    });
  });

  if (!faqDone && p.faqs.length > 0) {
    out.push(
      block(owner, 99, 'faq', {
        heading: ctx.supplements.selectors.faq,
        intro: null,
        faqIds: faqIdsFor(p).slice(0, 20)
      })
    );
  }
  return out.slice(0, 40);
}

/* ── Catalogue ──────────────────────────────────────────────────────────── */

export function buildCategories(ctx: BuildContext): CategoryRow[] {
  return ctx.serviceGroups.map((g, i) => ({
    id: stableId('category', g.title),
    slug: slugify(g.title),
    name: clip(g.title, 120),
    description: null,
    sort: i,
    published: true
  }));
}

export function buildServices(ctx: BuildContext, navItems: Link[]): ServiceRow[] {
  const categories = buildCategories(ctx);
  return pagesUnder(ctx, '/services/').map((p, i) => {
    const groupIndex = ctx.serviceGroups.findIndex((g) => g.links.some((l) => l.href === p.path));
    const category = categories[groupIndex >= 0 ? groupIndex : 0];
    if (!category) throw new Error('No service categories: publish the header navigation first.');
    return {
      id: stableId('service', p.path),
      slug: slugOf(p),
      category_id: category.id,
      title: clip(navLabel(ctx.serviceGroups, navItems, p.path) ?? p.h1 ?? slugOf(p), 120),
      summary: summaryFor(p),
      seo: seoFor(p),
      sections: sectionsFor(ctx, p, heroKey(ctx, `generated/category-${category.slug}.png`)),
      industry_ids: [],
      sort: i,
      published: true
    };
  });
}

export function buildIndustries(ctx: BuildContext, navItems: Link[]): IndustryRow[] {
  return pagesUnder(ctx, '/industries/').map((p, i) => ({
    id: stableId('industry', p.path),
    slug: slugOf(p),
    name: clip(navLabel(ctx.serviceGroups, navItems, p.path) ?? p.h1 ?? slugOf(p), 120),
    summary: summaryFor(p),
    seo: seoFor(p),
    sections: sectionsFor(ctx, p, heroKey(ctx, `generated/industry-${slugOf(p)}.png`)),
    sort: i,
    published: true
  }));
}

const FACT_KEYS = ['Duration', 'Industry', 'Services', 'Technologies'] as const;

/**
 * A case study's cover: its thumbnail from the home page's success stories (matched by folder
 * name, e.g. case_studies/pb_tractors ↔ pb-tractors), else the first case-study image on its own
 * page. Never the decorative banner pattern.
 */
function caseStudyCover(ctx: BuildContext, p: PageExtract): string | null {
  const slug = slugOf(p);
  const folderOf = (src: string) =>
    /\/case_studies\/([^/]+)\//.exec(src)?.[1]?.replace(/_/g, '-').toLowerCase();
  const matches = (src: string) => {
    const folder = folderOf(src);
    return Boolean(folder && (slug.startsWith(folder) || folder.startsWith(slug)));
  };
  const homeImages = ctx.pages.get('/')?.sections.flatMap((s) => s.images) ?? [];
  const pick =
    homeImages.find((img) => matches(img.src)) ??
    p.images.find((img) => folderOf(img.src) !== undefined && !/logo/i.test(img.src)) ??
    p.images.find((img) => folderOf(img.src) !== undefined);
  return pick ? ctx.media(pick.src) : null;
}

export function buildCaseStudies(
  ctx: BuildContext,
  services: ServiceRow[],
  industries: IndustryRow[]
): CaseStudyRow[] {
  return pagesUnder(ctx, '/case-studies/').map((p) => {
    const items = p.sections.flatMap((s) => s.items);
    const fact = (key: (typeof FACT_KEYS)[number]) =>
      items.find((it) => it.title === key)?.text.join(', ') ?? null;
    const technologies = (fact('Technologies') ?? '')
      .split(/,|\s·\s|\s\|\s/)
      .map((t) => clip(t, 60))
      .filter(Boolean)
      .slice(0, 30);
    const industryLabel = fact('Industry');
    const servicesLabel = fact('Services');
    const lower = (x: string | null) => (x ?? '').toLowerCase();
    const prose = items.filter(
      (it) => !(FACT_KEYS as readonly string[]).includes(it.title) && it.text.length > 0
    );
    const title = clip(p.h1 ?? p.meta.title ?? slugOf(p), 160);
    const cover = caseStudyCover(ctx, p);
    const sections: Section[] = [
      block(p.path, 0, 'hero', {
        eyebrow: null,
        headline: clip(title, 120),
        highlight: null,
        subline: p.meta.description ? clip(p.meta.description, 300) : null,
        primaryCta: ctx.supplements.hero.primaryCta,
        secondaryCta: null,
        image: cover ?? ctx.media(ctx.supplements.hero.image),
        focal: null,
        messages: [],
        proof: []
      }),
      ...prose.slice(0, 12).map((it, i) =>
        block(p.path, i + 1, 'text_media', {
          heading: clip(it.title, 120),
          body: richText(it.text.slice(0, 12).map((t) => ({ p: clip(t, 1200) }))),
          image: it.image ? ctx.media(it.image.src) : null,
          imageSide: i % 2 === 0 ? 'right' : 'left'
        })
      )
    ];
    return {
      id: stableId('case_study', p.path),
      slug: slugOf(p),
      title,
      client_name: title.includes(' - ') ? clip(title.split(' - ')[0] ?? '', 120) : null,
      summary: summaryFor(p),
      cover_media_id: cover,
      facts: {
        duration: fact('Duration') ? clip(fact('Duration') ?? '', 80) : null,
        industry: industryLabel ? clip(industryLabel, 120) : null,
        services: servicesLabel ? clip(servicesLabel, 200) : null,
        technologies
      },
      sections,
      service_ids: services
        .filter((s) => lower(servicesLabel).includes(s.title.toLowerCase()))
        .map((s) => s.id)
        .slice(0, 20),
      industry_ids: industries
        .filter((ind) => {
          const name = ind.name.toLowerCase();
          return (
            lower(industryLabel).includes(name) ||
            name.includes(lower(industryLabel).split(/[ &,]/)[0] ?? '__')
          );
        })
        .map((ind) => ind.id)
        .slice(0, 20),
      published_at: p.fetchedAt,
      seo: seoFor(p),
      published: true
    };
  });
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The article body without the byline/date/table-of-contents head and the trailing contact block. */
export function articleBody(
  nodes: ArticleNode[],
  stopHeadings: string[]
): { body: ArticleNode[]; date: string | null } {
  const date = nodes.find((n) => 'text' in n && DATE.test(n.text));
  const start = nodes.findIndex((n) => n.type === 'h2');
  const from = start >= 0 ? start : 0;
  const stop = nodes.findIndex(
    (n, i) =>
      i > from && 'text' in n && stopHeadings.some((h) => n.text.toLowerCase() === h.toLowerCase())
  );
  return {
    body: nodes.slice(from, stop > from ? stop : undefined),
    date: date && 'text' in date ? date.text : null
  };
}

export function postBody(nodes: ArticleNode[]) {
  const blocks: RichBlock[] = [];
  for (const n of nodes.slice(0, 400)) {
    if (n.type === 'ul' || n.type === 'ol') blocks.push({ ul: n.items.map((x) => clip(x, 1000)) });
    else if (n.type === 'h2' || n.type === 'h3' || n.type === 'h4') {
      blocks.push({ heading: n.type, text: clip(n.text, 200) });
    } else if (n.type === 'quote') blocks.push({ quote: clip(n.text, 1200) });
    else if ('text' in n) blocks.push({ p: clip(n.text, 2000) });
  }
  return richText(blocks);
}

export function buildPosts(ctx: BuildContext): PostRow[] {
  const stops = [
    ctx.supplements.leadForm.heading,
    'Location',
    'Contact Number',
    'Email',
    ctx.supplements.selectors.testimonials
  ];
  return pagesUnder(ctx, '/blog/').map((p) => {
    const { body, date } = articleBody(p.article, stops);
    const cover = p.images[0] ? ctx.media(p.images[0].src) : null;
    return {
      id: stableId('post', p.path),
      slug: slugOf(p),
      title: clip(p.h1 ?? p.meta.title ?? slugOf(p), 160),
      excerpt: summaryFor(p),
      cover_media_id: cover,
      author_id: null,
      body: postBody(body),
      tag_ids: [],
      service_ids: [],
      industry_ids: [],
      published_at: date ? `${date}T00:00:00.000Z` : p.fetchedAt,
      seo: seoFor(p),
      published: true
    };
  });
}

/* ── Listing pages ──────────────────────────────────────────────────────── */

const LISTINGS = [
  { path: '/services', collection: 'services', groupByCategory: true },
  { path: '/industries', collection: 'industries', groupByCategory: false },
  { path: '/case-studies', collection: 'case_studies', groupByCategory: false },
  { path: '/blog', collection: 'posts', groupByCategory: false }
] as const;

export function buildListingPages(ctx: BuildContext): PageInput[] {
  return LISTINGS.flatMap(({ path, collection, groupByCategory }) => {
    const p = ctx.pages.get(path);
    if (!p) return [];
    const first = p.sections.find((s) => s.heading === p.h1) ?? p.sections[0];
    const heroImage =
      (first?.images[0] && ctx.media(first.images[0].src)) ?? ctx.media(ctx.supplements.hero.image);
    if (!heroImage) throw new Error(`${path}: no hero image`);
    const grid = p.sections.find((s) => s !== first && s.heading);
    return [
      {
        id: stableId('page', path),
        path,
        title: clip(p.h1 ?? p.meta.title ?? path, 120),
        seo: seoFor(p),
        sections: [
          block(path, 0, 'hero', {
            eyebrow: null,
            headline: clip(p.h1 ?? '', 120),
            highlight: null,
            subline: first?.intro[0] ? clip(first.intro[0], 300) : null,
            primaryCta: ctx.supplements.hero.primaryCta,
            secondaryCta: null,
            image: heroImage,
            focal: null,
            messages: [],
            proof: []
          }),
          block(path, 1, 'collection_grid', {
            heading: grid?.heading ? clip(grid.heading, 120) : null,
            intro: grid?.intro[0] ? clip(grid.intro[0], 400) : null,
            collection,
            groupByCategory,
            limit: collection === 'posts' ? null : null
          }),
          block(path, 2, 'cta_banner', {
            heading: ctx.supplements.leadForm.heading,
            text: ctx.supplements.leadForm.intro,
            cta: ctx.supplements.hero.primaryCta,
            secondary: null
          })
        ]
      }
    ];
  });
}

/** The home page's "success stories" block, inserted after the expertise section. */
export function homeCaseStudiesBlock(ctx: BuildContext): Section {
  const home = ctx.pages.get('/');
  const s = home?.sections.find((x) => x.items.length >= 6 && x.images.length >= 3);
  return block('/', 45, 'case_studies', {
    heading: s?.heading ? clip(s.heading, 120) : null,
    intro: s?.intro[0] ? clip(s.intro[0], 400) : null,
    caseStudyIds: [],
    limit: 6
  });
}

/** Legal pages: every clause heading and its paragraphs as one rich-text body. */
export function buildLegalPages(ctx: BuildContext): PageInput[] {
  return ['/privacy-policy', '/terms-of-use'].flatMap((path) => {
    const p = ctx.pages.get(path);
    if (!p) return [];
    const blocks: RichBlock[] = [];
    for (const s of p.sections) {
      for (const text of s.intro) blocks.push({ p: clip(text, 2000) });
      for (const item of s.items) {
        blocks.push({ heading: 'h2', text: clip(item.title, 200) });
        for (const text of item.text) blocks.push({ p: clip(text, 2000) });
      }
    }
    return [
      {
        id: stableId('page', path),
        path,
        title: clip(p.h1 ?? p.meta.title ?? path, 120),
        seo: seoFor(p),
        sections: [block(path, 0, 'rich_text', { body: richText(blocks.slice(0, 400)) })]
      }
    ];
  });
}
