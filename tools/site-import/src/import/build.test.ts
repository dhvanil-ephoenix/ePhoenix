import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pageExtractSchema, type PageExtract } from '../types.ts';
import {
  buildClients,
  buildFaqs,
  buildPages,
  buildStats,
  buildTeam,
  buildTestimonials,
  splitRole,
  supplementsSchema,
  type BuildContext
} from './build.ts';
import { stableId, storagePath } from './ids.ts';

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data');

function loadContext(): BuildContext {
  const pages = new Map<string, PageExtract>();
  for (const file of readdirSync(path.join(dataDir, 'pages'))) {
    const page = pageExtractSchema.parse(
      JSON.parse(readFileSync(path.join(dataDir, 'pages', file), 'utf8'))
    );
    pages.set(page.path, page);
  }
  const supplements = supplementsSchema.parse(
    JSON.parse(readFileSync(path.join(dataDir, 'supplements.json'), 'utf8'))
  );
  return {
    pages,
    supplements,
    media: (key) => stableId('media', key),
    serviceGroups: [
      { title: 'Group A', href: null, links: [{ label: 'One', href: '/services/one' }] },
      { title: 'Group B', href: '/services', links: [] }
    ]
  };
}

const ctx = loadContext();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('ids', () => {
  it('stableId is a deterministic v5 UUID that ignores case and spacing at the ends', () => {
    expect(stableId('faq', 'Hello')).toMatch(UUID);
    expect(stableId('faq', ' hello ')).toBe(stableId('faq', 'Hello'));
    expect(stableId('faq', 'Hello')).not.toBe(stableId('stat', 'Hello'));
  });

  it('storagePath keeps paths inside import/ with allowed characters only', () => {
    expect(storagePath('images/Clients/Our Clients/A.webp')).toBe(
      'import/images/clients/our-clients/a.webp'
    );
    expect(storagePath('../../etc/x.png')).toBe('import/etc/x.png');
    expect(storagePath('a//b..c.png')).toBe('import/a/b.c.png');
  });
});

describe('splitRole', () => {
  it('splits on the last " of "', () => {
    expect(splitRole('Head of Engineering of Element Engineering')).toEqual({
      role: 'Head of Engineering',
      company: 'Element Engineering'
    });
    expect(splitRole('Founder')).toEqual({ role: 'Founder', company: null });
  });
});

describe('collections', () => {
  it('stats come from supplements in order', () => {
    const stats = buildStats(ctx);
    expect(stats.map((s) => s.value)).toEqual(['7+', '100+', '10+', '90+']);
    expect(stats.every((s) => UUID.test(s.id))).toBe(true);
  });

  it('testimonials have a quote, an author and split role/company', () => {
    const rows = buildTestimonials(ctx);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    for (const row of rows) {
      expect(row.quote.length).toBeGreaterThan(20);
      expect(row.quote.length).toBeLessThanOrEqual(1000);
      expect(row.author).not.toBe('');
      expect(row.company).not.toBeNull();
    }
  });

  it('FAQs are de-duplicated by question and within length limits', () => {
    const rows = buildFaqs(ctx, ['/', '/contact', '/services/aws-engineering']);
    const questions = rows.map((r) => r.question.toLowerCase());
    expect(new Set(questions).size).toBe(questions.length);
    expect(rows.every((r) => r.question.length <= 200 && r.answer.length <= 1500)).toBe(true);
  });

  it('client logos all resolve to media and only keep https links', () => {
    const rows = buildClients(ctx);
    expect(rows.length).toBeGreaterThanOrEqual(15);
    expect(rows.every((r) => r.url === null || r.url.startsWith('https://'))).toBe(true);
  });

  it('team members come from supplements with photos matched by name', () => {
    const rows = buildTeam(ctx);
    expect(rows).toHaveLength(ctx.supplements.team.length);
    expect(rows.every((r) => r.photo_media_id !== null)).toBe(true);
  });
});

describe('pages', () => {
  const pages = buildPages(ctx);

  it('builds the four pages at their live paths, each starting with a hero', () => {
    expect(pages.map((p) => p.path)).toEqual(['/', '/about', '/clients', '/contact']);
    for (const p of pages) {
      expect(p.sections[0]?.type).toBe('hero');
      expect(p.title).not.toBe('');
      expect(new Set(p.sections.map((s) => s.id)).size).toBe(p.sections.length);
    }
  });

  it('the home hero respects the hero limits', () => {
    const hero = pages[0]?.sections[0]?.data as {
      headline: string;
      highlight: string | null;
      messages: string[];
    };
    expect(hero.headline.length).toBeLessThanOrEqual(120);
    expect(hero.highlight === null || hero.headline.includes(hero.highlight)).toBe(true);
    expect(hero.messages.length).toBeLessThanOrEqual(3);
    expect(hero.messages.every((m) => m.length <= 48)).toBe(true);
  });

  it('every FAQ id referenced by a page exists in the FAQ collection', () => {
    const faqIds = new Set(buildFaqs(ctx, ['/', '/contact']).map((f) => f.id));
    for (const p of pages) {
      for (const s of p.sections.filter((section) => section.type === 'faq')) {
        const ids = (s.data as { faqIds: string[] }).faqIds;
        expect(ids.length).toBeGreaterThan(0);
        expect(ids.every((id) => faqIds.has(id))).toBe(true);
      }
    }
  });

  it('never imports placeholder copy and keeps meta descriptions within 160 characters', () => {
    const json = JSON.stringify(pages);
    expect(json).not.toMatch(/lorem ipsum/i);
    expect(pages.every((p) => (p.seo.description ?? '').length <= 160)).toBe(true);
  });
});
