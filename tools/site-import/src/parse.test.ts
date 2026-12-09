import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { originalImageUrl, parseGlobal, parsePage, toSitePath } from './parse.ts';
import { pageExtractSchema } from './types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, '__fixtures__/page.html'), 'utf8');
const url = 'https://www.example.com/services/aws-engineering';

describe('originalImageUrl', () => {
  it('unwraps Next.js optimised image URLs', () => {
    expect(originalImageUrl('/_next/image?url=%2Fimages%2Fx.webp&w=64&q=75', url)).toBe(
      'https://www.example.com/images/x.webp'
    );
  });

  it('resolves relative and keeps absolute URLs', () => {
    expect(originalImageUrl('/images/y.png', url)).toBe('https://www.example.com/images/y.png');
    expect(originalImageUrl('https://cdn.example.org/z.jpg', url)).toBe(
      'https://cdn.example.org/z.jpg'
    );
  });

  it('rejects empty, data: and non-http sources', () => {
    expect(originalImageUrl(undefined, url)).toBeNull();
    expect(originalImageUrl('', url)).toBeNull();
    expect(originalImageUrl('data:image/png;base64,AAA', url)).toBeNull();
    expect(originalImageUrl('javascript:alert(1)', url)).toBeNull();
    expect(originalImageUrl('/_next/image?w=64', url)).toBeNull();
  });
});

describe('toSitePath', () => {
  it('turns same-site links into paths without a trailing slash, ignoring www', () => {
    expect(toSitePath('https://example.com/contact/', url)).toBe('/contact');
    expect(toSitePath('/', url)).toBe('/');
    expect(toSitePath('/blog?page=2', url)).toBe('/blog?page=2');
  });

  it('keeps external links absolute', () => {
    expect(toSitePath('https://www.linkedin.com/company/x', url)).toBe(
      'https://www.linkedin.com/company/x'
    );
  });
});

describe('parsePage', () => {
  const page = parsePage(html, url, '2026-11-11T00:00:00.000Z');

  it('produces output that matches the schema', () => {
    expect(() => pageExtractSchema.parse(page)).not.toThrow();
  });

  it('reads and normalises the meta tags', () => {
    expect(page.meta.title).toBe('AWS Engineering | Example Co');
    expect(page.meta.description).toBe('Precision AWS architecture.');
    expect(page.meta.canonical).toBe('https://www.example.com/services/aws-engineering');
    expect(page.meta.robots).toBeNull();
  });

  it('keeps word boundaries across <br> in headings', () => {
    expect(page.h1).toBe('Precision AWS Architecture');
  });

  it('reads FAQs from FAQPage JSON-LD and skips questions without answers', () => {
    expect(page.faqs).toEqual([{ question: 'Do you support AWS?', answer: 'Yes, fully.' }]);
  });

  it('reads breadcrumbs from @graph in position order and skips invalid JSON-LD', () => {
    expect(page.breadcrumbs.map((b) => b.name)).toEqual(['Home', 'Services']);
    expect(page.jsonLd).toHaveLength(2);
  });

  it('groups section content into intro, items, lists, CTAs and counters', () => {
    expect(page.sections).toHaveLength(2);
    const [hero, gap] = page.sections;
    expect(hero?.id).toBe('hero');
    expect(hero?.ctas).toEqual([{ label: 'Book a call', href: '/contact' }]);

    expect(gap?.heading).toBe('The Gap');
    expect(gap?.intro).toContain('Why it matters.');
    expect(gap?.intro).not.toContain('Slow under load.');
    expect(gap?.items.map((i) => i.title)).toEqual(['Latency at Scale', 'Security Risks']);
    expect(gap?.items[0]?.text).toEqual(['Slow under load.']);
    expect(gap?.items[0]?.image).toEqual({
      src: 'https://www.example.com/images/a.webp',
      alt: 'A'
    });
    expect(gap?.items[1]?.text).toEqual(['Open buckets.', 'IAM', 'KMS']);
    expect(gap?.lists).toContainEqual(['One', 'Two']);
    expect(gap?.stats).toEqual([{ value: '150', label: 'Projects' }]);
  });

  it('collects main images and internal/external links', () => {
    expect(page.images.map((i) => i.src)).toEqual(['https://www.example.com/images/a.webp']);
    expect(page.links.internal).toEqual(['/contact']);
  });
});

describe('parseGlobal', () => {
  const global = parseGlobal(html, 'https://www.example.com/');

  it('reads the logo and header links', () => {
    expect(global.logo?.src).toBe('https://www.example.com/images/logo/logo.webp');
    expect(global.headerLinks.map((l) => l.href)).toEqual(['/services', '/contact']);
  });

  it('reads footer contacts, socials and images', () => {
    expect(global.footer.emails).toEqual(['sales@example.com', 'hello@example.com']);
    expect(global.footer.phones).toEqual(['+91 99999 00000']);
    expect(global.footer.socials).toEqual(['https://www.linkedin.com/company/example']);
    expect(global.footer.images[0]?.alt).toBe('Badge');
  });
});
