import { z } from 'zod';
import type { PageExtract, Section as ExtractSection } from '../types.ts';
import { stableId } from './ids.ts';

/* ── Supplements (data/supplements.json) ─────────────────────────────────── */

const linkSchema = z.object({ label: z.string(), href: z.string() });

export const supplementsSchema = z.object({
  stats: z.array(z.object({ value: z.string(), label: z.string() })),
  team: z.array(z.object({ name: z.string(), role: z.string(), linkedin: z.url().nullable() })),
  hero: z.object({
    headline: z.string().max(120).optional(),
    subline: z.string().max(300).optional(),
    highlight: z.string(),
    primaryCta: linkSchema,
    secondaryCta: linkSchema,
    messages: z.array(z.string().max(48)).max(3),
    proof: z.array(z.object({ icon: z.enum(['star', 'check', 'none']), text: z.string() })),
    image: z.string(),
    imageAlt: z.string()
  }),
  aboutSoftwareCards: z.record(z.string(), z.string()),
  leadForm: z.object({
    heading: z.string(),
    intro: z.string(),
    submitLabel: z.string(),
    successMessage: z.string()
  }),
  selectors: z.object({
    homeWhy: z.string(),
    homeStatsHeading: z.string(),
    homeExpertise: z.string(),
    testimonials: z.string(),
    faq: z.string(),
    logoWall: z.string(),
    aboutStory: z.string(),
    aboutValues: z.string(),
    aboutMission: z.string(),
    aboutVision: z.string(),
    aboutTeam: z.string(),
    aboutSoftware: z.string(),
    clientsOutcomes: z.string(),
    clientsIndustries: z.string(),
    clientsCta: z.string()
  }),
  knownBrokenMedia: z.array(z.string())
});
export type Supplements = z.infer<typeof supplementsSchema>;

/* ── Output shapes (the @ephoenix/content contract) ─────────────────────── */

export interface Link {
  label: string;
  href: string;
}
export interface Section {
  id: string;
  type: string;
  hidden: boolean;
  data: Record<string, unknown>;
}
export interface PageInput {
  id: string;
  path: string;
  title: string;
  seo: {
    title: string | null;
    description: string | null;
    og_image_media_id: string | null;
    noindex: boolean;
  };
  sections: Section[];
}
export interface TestimonialRow {
  id: string;
  quote: string;
  author: string;
  role: string | null;
  company: string | null;
  avatar_media_id: string | null;
  rating: number | null;
  sort: number;
  published: boolean;
}
export interface FaqRow {
  id: string;
  question: string;
  answer: string;
  sort: number;
  published: boolean;
}
export interface ClientRow {
  id: string;
  name: string;
  logo_media_id: string;
  url: string | null;
  sort: number;
  published: boolean;
}
export interface StatRow {
  id: string;
  value: string;
  label: string;
  sort: number;
  published: boolean;
}
export interface TeamRow {
  id: string;
  name: string;
  role: string;
  photo_media_id: string | null;
  bio: string | null;
  linkedin: string | null;
  sort: number;
  published: boolean;
}

/** Resolves an image (an extracted `src` URL, or `generated/<file>`) to a media id. */
export type MediaResolver = (key: string) => string | null;

/** A navigation group, read from the published header_nav global. */
export interface NavGroup {
  title: string;
  href: string | null;
  links: Link[];
}

export interface BuildContext {
  pages: Map<string, PageExtract>;
  supplements: Supplements;
  media: MediaResolver;
  serviceGroups: NavGroup[];
}

/* ── Helpers ────────────────────────────────────────────────────────────── */

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const atWord = cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40));
  return `${atWord.replace(/[\s,;:.-]+$/, '')}…`;
}

function page(ctx: BuildContext, path: string): PageExtract {
  const found = ctx.pages.get(path);
  if (!found) throw new Error(`Extracted page ${path} is missing; run the extractor first.`);
  return found;
}

function sectionByHeading(p: PageExtract, heading: string): ExtractSection {
  const found = p.sections.find((s) => s.heading?.toLowerCase() === heading.toLowerCase());
  if (!found) throw new Error(`${p.path}: no section headed "${heading}"`);
  return found;
}

function sectionWithItem(p: PageExtract, itemTitle: string): ExtractSection {
  const found = p.sections.find((s) => s.items.some((i) => i.title === itemTitle));
  if (!found) throw new Error(`${p.path}: no section with an item "${itemTitle}"`);
  return found;
}

function block(
  pagePath: string,
  index: number,
  type: string,
  data: Record<string, unknown>
): Section {
  return { id: stableId('section', `${pagePath}#${index}:${type}`), type, hidden: false, data };
}

function requireMedia(ctx: BuildContext, key: string, what: string): string {
  const id = ctx.media(key);
  if (!id) throw new Error(`No media for ${what} (${key}); upload media before building pages.`);
  return id;
}

/** Description for a page: the live meta description, clipped to 160 characters. */
function metaDescription(p: PageExtract): string | null {
  return p.meta.description ? clip(p.meta.description, 160) : null;
}

/* ── Rich text (Lexical serialized state) ───────────────────────────────── */

const textNode = (text: string) => ({
  type: 'text',
  version: 1,
  text,
  format: 0,
  detail: 0,
  mode: 'normal',
  style: ''
});
const elementBase = { version: 1, direction: null, format: '', indent: 0 };

export type RichBlock =
  | { p: string }
  | { ul: string[] }
  | { link: Link }
  | { heading: 'h2' | 'h3' | 'h4'; text: string }
  | { quote: string };

export function richText(blocks: RichBlock[]) {
  return {
    root: {
      type: 'root',
      ...elementBase,
      children: blocks.map((b) => {
        if ('p' in b) return { type: 'paragraph', ...elementBase, children: [textNode(b.p)] };
        if ('heading' in b) {
          return { type: 'heading', ...elementBase, tag: b.heading, children: [textNode(b.text)] };
        }
        if ('quote' in b) return { type: 'quote', ...elementBase, children: [textNode(b.quote)] };
        if ('ul' in b) {
          return {
            type: 'list',
            ...elementBase,
            listType: 'bullet',
            start: 1,
            tag: 'ul',
            children: b.ul.map((item, i) => ({
              type: 'listitem',
              ...elementBase,
              value: i + 1,
              children: [textNode(item)]
            }))
          };
        }
        return {
          type: 'paragraph',
          ...elementBase,
          children: [
            {
              type: 'link',
              ...elementBase,
              url: b.link.href,
              rel: null,
              target: null,
              title: null,
              children: [textNode(b.link.label)]
            }
          ]
        };
      })
    }
  };
}

/* ── Collections ────────────────────────────────────────────────────────── */

export function buildStats(ctx: BuildContext): StatRow[] {
  return ctx.supplements.stats.map((s, i) => ({
    id: stableId('stat', s.label),
    value: s.value,
    label: s.label,
    sort: i,
    published: true
  }));
}

/** "Founder & CEO of Doolen Strategic Partners" → role + company (the live data joins them with " of "). */
export function splitRole(line: string): { role: string | null; company: string | null } {
  const at = line.lastIndexOf(' of ');
  if (at <= 0) return { role: line || null, company: null };
  return { role: line.slice(0, at).trim() || null, company: line.slice(at + 4).trim() || null };
}

export function buildTestimonials(ctx: BuildContext): TestimonialRow[] {
  const section = sectionByHeading(page(ctx, '/'), ctx.supplements.selectors.testimonials);
  return section.items
    .filter((item) => item.text.length >= 1)
    .map((item, i) => {
      const [quote = '', roleLine = ''] = item.text;
      const { role, company } = splitRole(roleLine);
      return {
        id: stableId('testimonial', `${item.title}|${quote.slice(0, 60)}`),
        quote: clip(quote, 1000),
        author: item.title,
        role,
        company,
        avatar_media_id: null,
        rating: null,
        sort: i,
        published: true
      };
    });
}

/** FAQs from every given page, de-duplicated by question; ids are stable per question. */
export function buildFaqs(ctx: BuildContext, paths: string[]): FaqRow[] {
  const byQuestion = new Map<string, FaqRow>();
  for (const path of paths) {
    for (const faq of page(ctx, path).faqs) {
      const key = faq.question.toLowerCase();
      if (byQuestion.has(key)) continue;
      byQuestion.set(key, {
        id: stableId('faq', faq.question),
        question: clip(faq.question, 200),
        answer: clip(faq.answer, 1500),
        sort: byQuestion.size,
        published: true
      });
    }
  }
  return [...byQuestion.values()];
}

export function faqIdsFor(p: PageExtract): string[] {
  return p.faqs.map((f) => stableId('faq', f.question));
}

export function buildClients(ctx: BuildContext): ClientRow[] {
  const section = sectionByHeading(page(ctx, '/clients'), ctx.supplements.selectors.logoWall);
  return section.images
    .filter((img) => img.alt)
    .map((img, i) => {
      const link = section.ctas.find((c) =>
        c.label.toLowerCase().startsWith(img.alt.toLowerCase())
      );
      const url = link && /^https:\/\//.test(link.href) ? link.href : null;
      return {
        id: stableId('client', img.alt),
        name: img.alt,
        logo_media_id: requireMedia(ctx, img.src, `client logo ${img.alt}`),
        url,
        sort: i,
        published: true
      };
    });
}

export function buildTeam(ctx: BuildContext): TeamRow[] {
  const about = page(ctx, '/about');
  const photos = new Map(about.images.map((img) => [img.alt.toLowerCase(), img.src]));
  return ctx.supplements.team.map((member, i) => {
    const photo = photos.get(member.name.toLowerCase());
    return {
      id: stableId('team', member.name),
      name: member.name,
      role: member.role,
      photo_media_id: photo ? ctx.media(photo) : null,
      bio: null,
      linkedin: member.linkedin,
      sort: i,
      published: true
    };
  });
}

/* ── Pages ──────────────────────────────────────────────────────────────── */

function leadForm(ctx: BuildContext, path: string, index: number): Section {
  const lf = ctx.supplements.leadForm;
  return block(path, index, 'lead_form', {
    heading: lf.heading,
    intro: lf.intro,
    submitLabel: lf.submitLabel,
    successMessage: lf.successMessage,
    showContact: true
  });
}

function pageHero(
  ctx: BuildContext,
  p: PageExtract,
  imageKey: string,
  extra: Partial<Record<string, unknown>> = {}
): Section {
  const first = p.sections[0];
  return block(p.path, 0, 'hero', {
    eyebrow: null,
    headline: clip(p.h1 ?? '', 120),
    highlight: null,
    subline: first?.intro[0] ? clip(first.intro[0], 300) : null,
    primaryCta: ctx.supplements.hero.primaryCta,
    secondaryCta: null,
    image: requireMedia(ctx, imageKey, `${p.path} hero image`),
    focal: null,
    messages: [],
    proof: [],
    ...extra
  });
}

function pageInput(p: PageExtract, sections: Section[]): PageInput {
  return {
    id: stableId('page', p.path),
    path: p.path,
    title: p.h1 ?? p.meta.title ?? p.path,
    seo: {
      title: p.meta.title ? clip(p.meta.title.replace(/\s*\|.*$/, ''), 70) : null,
      description: metaDescription(p),
      og_image_media_id: null,
      noindex: false
    },
    sections
  };
}

/**
 * The home page's "Why choose" points as a shifts ledger (Halyard): each point (its text is the
 * note, word for word) gets a short title and the old way it replaces. The titles and old ways are
 * drafts for the site owner to approve or edit in the admin; a point not listed here leaves the
 * section as ordinary cards.
 */
const HOME_SHIFTS: Readonly<Record<string, { before: string; title: string }>> = {
  'Comprehensive services tailored for growth': {
    before: 'One-size packages',
    title: 'Tailored services'
  },
  'Cutting-edge technology and tools': { before: 'Yesterday’s stack', title: 'Current technology' },
  'Proven track record of success': { before: 'Promises', title: 'Proven results' },
  'Dedicated team of experts': { before: 'Rotating freelancers', title: 'Dedicated experts' }
};

/** Draft copy for the free-consultation section (Halyard's report), for the site owner to approve. */
const HOME_CONSULTATION = {
  heading: 'A free project consultation',
  text: 'Tell us what you want to build or fix. We look at it with you, then suggest where to start and what it takes.',
  button: 'Request my consultation'
};

export function buildHome(ctx: BuildContext): PageInput {
  const sel = ctx.supplements.selectors;
  const p = page(ctx, '/');
  const h = ctx.supplements.hero;
  const testimonials = sectionByHeading(p, sel.testimonials);
  const why = sectionByHeading(p, sel.homeWhy);
  const expertise = sectionByHeading(p, sel.homeExpertise);
  const faq = sectionByHeading(p, sel.faq);
  const headline = p.h1 ?? '';
  const industriesPage = ctx.pages.get('/industries');
  const industries = industriesPage?.sections.find((x) => x !== industriesPage.sections[0] && x.heading);
  const points = (why.lists[0] ?? []).map((t) => t.replace(/^[•·\-\s]+/, '').trim());

  const sections: Section[] = [
    block(p.path, 0, 'hero', {
      eyebrow: null,
      headline: clip(h.headline ?? headline, 120),
      highlight: null,
      subline: h.subline
        ? clip(h.subline, 300)
        : p.sections[0]?.intro[0]
          ? clip(p.sections[0].intro[0], 300)
          : null,
      primaryCta: h.primaryCta,
      secondaryCta: h.secondaryCta,
      image: requireMedia(ctx, h.image, 'home hero image'),
      focal: { x: 70, y: 45 },
      messages: h.messages,
      proof: h.proof
    }),
    block(p.path, 1, 'logo_wall', { heading: sel.logoWall, clientIds: [] }),
    // The expertise section reads the live catalogue: categories and their services as links.
    block(p.path, 2, 'collection_grid', {
      heading: expertise.heading,
      intro: expertise.intro[0] ?? null,
      collection: 'services',
      groupByCategory: true,
      limit: null
    }),
    // "Why choose" as the shifts ledger: the old way struck out → the point.
    block(p.path, 3, 'cards', {
      eyebrow: null,
      heading: clip(why.heading ?? sel.homeWhy, 120),
      intro: null,
      variant: 'value',
      columns: 2,
      items: points.map((point) => ({
        title: clip(HOME_SHIFTS[point]?.title ?? point, 80),
        text: clip(point.endsWith('.') ? point : `${point}.`, 400),
        href: null,
        image: null,
        before: HOME_SHIFTS[point]?.before ?? null
      }))
    }),
    // The numbers ride under the ledger without a heading of their own (no repeated "Why choose").
    block(p.path, 4, 'stats', {
      heading: null,
      statIds: buildStats(ctx).map((s) => s.id)
    }),
    // Five industries as field notes, with the industries page's own heading and intro.
    block(p.path, 5, 'collection_grid', {
      heading: industries?.heading ? clip(industries.heading, 120) : null,
      intro: industries?.intro[0] ? clip(industries.intro[0], 400) : null,
      collection: 'industries',
      groupByCategory: false,
      limit: 5
    }),
    block(p.path, 6, 'testimonials', {
      heading: testimonials.heading,
      intro: testimonials.intro[0] ?? null,
      testimonialIds: []
    }),
    block(p.path, 7, 'cta_banner', {
      heading: HOME_CONSULTATION.heading,
      text: HOME_CONSULTATION.text,
      cta: { label: HOME_CONSULTATION.button, href: '/contact' },
      secondary: null
    }),
    block(p.path, 8, 'faq', {
      heading: faq.heading,
      intro: faq.intro[0] ?? null,
      faqIds: faqIdsFor(p)
    }),
    leadForm(ctx, p.path, 9)
  ];
  return pageInput(p, sections);
}

export function buildAbout(ctx: BuildContext): PageInput {
  const sel = ctx.supplements.selectors;
  const p = page(ctx, '/about');
  const story = sectionWithItem(p, sel.aboutStory);
  const values = sectionWithItem(p, sel.aboutValues);
  const mission = sectionWithItem(p, sel.aboutMission);
  const software = sectionWithItem(p, sel.aboutSoftware);
  const testimonials = sectionByHeading(p, sel.testimonials);
  const heroImage = p.sections[0]?.images[0]?.src;
  if (!heroImage) throw new Error('/about: no hero image');

  const valueItems = values.items.filter((i) => i.title !== sel.aboutValues);
  const missionItem = mission.items.find((i) => i.title === sel.aboutMission);
  const visionItem = mission.items.find((i) => i.title === sel.aboutVision);
  const missionTitle = mission.items[1]?.title;
  const visionTitle = mission.items[3]?.title;
  const softwareCards = software.items.filter((i) => i.title in ctx.supplements.aboutSoftwareCards);

  const sections: Section[] = [
    pageHero(ctx, p, heroImage),
    block(p.path, 1, 'text_media', {
      heading: sel.aboutStory,
      body: richText(story.intro.map((t) => ({ p: t }))),
      image: story.images[0] ? ctx.media(story.images[0].src) : null,
      imageSide: 'left'
    }),
    block(p.path, 2, 'stats', { heading: null, statIds: buildStats(ctx).map((s) => s.id) }),
    block(p.path, 3, 'cards', {
      eyebrow: null,
      heading: sel.aboutValues,
      intro: values.items[0]?.text[0] ?? null,
      variant: 'value',
      columns: 3,
      items: valueItems.map((i) => ({
        title: clip(i.title, 80),
        text: clip(i.text[0] ?? '', 400),
        href: null,
        image: null
      }))
    }),
    block(p.path, 4, 'team', {
      heading: sel.aboutTeam,
      intro: null,
      memberIds: []
    }),
    block(p.path, 5, 'text_media', {
      heading: missionTitle ?? sel.aboutMission,
      body: richText([{ p: missionItem?.text[0] ?? '' }]),
      image: mission.images[0] ? ctx.media(mission.images[0].src) : null,
      imageSide: 'right'
    }),
    block(p.path, 6, 'text_media', {
      heading: visionTitle ?? sel.aboutVision,
      body: richText([{ p: visionItem?.text[0] ?? '' }]),
      image: mission.images[1] ? ctx.media(mission.images[1].src) : null,
      imageSide: 'left'
    }),
    block(p.path, 7, 'cards', {
      eyebrow: null,
      heading: sel.aboutSoftware,
      intro: null,
      variant: 'capability',
      columns: 3,
      items: softwareCards.map((i) => {
        const href = ctx.supplements.aboutSoftwareCards[i.title] ?? '/services';
        const target = ctx.pages.get(href);
        return {
          title: clip(i.title, 80),
          text: clip(target?.meta.description ?? i.title, 400),
          href,
          image: null
        };
      })
    }),
    block(p.path, 8, 'testimonials', {
      heading: testimonials.heading,
      intro: testimonials.intro[0] ?? null,
      testimonialIds: []
    }),
    leadForm(ctx, p.path, 9)
  ];
  return pageInput(p, sections);
}

export function buildClientsPage(ctx: BuildContext): PageInput {
  const sel = ctx.supplements.selectors;
  const p = page(ctx, '/clients');
  const outcomes = sectionByHeading(p, sel.clientsOutcomes);
  const testimonials = sectionByHeading(p, sel.testimonials);
  const industries = sectionByHeading(p, sel.clientsIndustries);
  const cta = sectionByHeading(p, sel.clientsCta);
  const heroImage = p.sections[0]?.images[0]?.src;
  if (!heroImage) throw new Error('/clients: no hero image');

  const sections: Section[] = [
    pageHero(ctx, p, heroImage),
    block(p.path, 1, 'logo_wall', { heading: sel.logoWall, clientIds: [] }),
    block(p.path, 2, 'cards', {
      eyebrow: null,
      heading: outcomes.heading,
      intro: outcomes.intro[0] ?? null,
      variant: 'feature',
      columns: 3,
      items: outcomes.items.map((i) => ({
        title: clip(i.title, 80),
        text: clip(i.text[0] ?? '', 400),
        href: null,
        image: null
      }))
    }),
    block(p.path, 3, 'testimonials', {
      heading: testimonials.heading,
      intro: testimonials.intro[0] ?? null,
      testimonialIds: []
    }),
    block(p.path, 4, 'cards', {
      eyebrow: null,
      heading: industries.heading,
      intro: industries.intro[0] ?? null,
      variant: 'capability',
      columns: 3,
      items: industries.items.map((i) => ({
        title: clip(i.title, 80),
        text: clip(i.text[0] ?? '', 400),
        href: null,
        image: null
      }))
    }),
    block(p.path, 5, 'cta_banner', {
      heading: cta.heading,
      text: cta.intro[0] ? clip(cta.intro[0], 300) : null,
      cta: ctx.supplements.hero.primaryCta,
      secondary: null
    }),
    leadForm(ctx, p.path, 6)
  ];
  return pageInput(p, sections);
}

export function buildContactPage(ctx: BuildContext): PageInput {
  const sel = ctx.supplements.selectors;
  const p = page(ctx, '/contact');
  const home = page(ctx, '/');
  const faq = sectionByHeading(p, sel.faq);
  const sections: Section[] = [
    pageHero(ctx, p, ctx.supplements.hero.image, { primaryCta: null }),
    leadForm(ctx, p.path, 1),
    block(p.path, 2, 'faq', {
      heading: faq.heading,
      intro: faq.intro[0] ?? null,
      // The contact page repeats the home FAQs (its own JSON-LD lists none).
      faqIds: p.faqs.length ? faqIdsFor(p) : faqIdsFor(home)
    })
  ];
  return pageInput(p, sections);
}

export function buildPages(ctx: BuildContext): PageInput[] {
  return [buildHome(ctx), buildAbout(ctx), buildClientsPage(ctx), buildContactPage(ctx)];
}
