import { load, type CheerioAPI } from 'cheerio';
import type {
  ArticleNode,
  Faq,
  GlobalExtract,
  Item,
  Link,
  MediaRef,
  PageExtract,
  Section
} from './types.ts';

type Sel = ReturnType<CheerioAPI>;

/** Collapses whitespace and trims. */
export function normalizeSpace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Visible text of an element. `<br>` and block boundaries become spaces, so headings such as
 * `for<br>Your` read "for Your" instead of "forYour".
 */
export function textOf($: CheerioAPI, el: Sel): string {
  const clone = el.clone();
  clone.find('br').replaceWith(' ');
  clone.find('script, style, noscript, svg').remove();
  clone.find('div, p, li, span, h1, h2, h3, h4, h5, h6').each((_, node) => {
    $(node).prepend(' ').append(' ');
  });
  return normalizeSpace(clone.text());
}

/**
 * Resolves an image `src` to the original asset URL. Next.js optimised URLs
 * (`/_next/image?url=%2Fimages%2Fx.webp&w=…`) are unwrapped to the `url` parameter.
 */
export function originalImageUrl(src: string | undefined, base: string): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (trimmed === '' || trimmed.startsWith('data:')) return null;
  let resolved: URL;
  try {
    resolved = new URL(trimmed, base);
  } catch {
    return null;
  }
  if (resolved.pathname === '/_next/image') {
    const inner = resolved.searchParams.get('url');
    if (!inner) return null;
    try {
      resolved = new URL(inner, base);
    } catch {
      return null;
    }
  }
  if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
  return resolved.toString();
}

function imageOf($: CheerioAPI, img: Sel, base: string): MediaRef | null {
  const src = originalImageUrl(img.attr('src') ?? img.attr('data-src'), base);
  if (!src) return null;
  return { src, alt: normalizeSpace(img.attr('alt') ?? '') };
}

function uniqueBySrc(images: MediaRef[]): MediaRef[] {
  const seen = new Map<string, MediaRef>();
  for (const image of images) {
    const existing = seen.get(image.src);
    if (!existing || (!existing.alt && image.alt)) seen.set(image.src, image);
  }
  return [...seen.values()];
}

function attrOrNull(value: string | undefined): string | null {
  const v = value ? normalizeSpace(value) : '';
  return v === '' ? null : v;
}

export function parseMeta($: CheerioAPI): PageExtract['meta'] {
  return {
    title: attrOrNull($('head > title').first().text()),
    description: attrOrNull($('meta[name="description"]').attr('content')),
    canonical: attrOrNull($('link[rel="canonical"]').attr('href')),
    robots: attrOrNull($('meta[name="robots"]').attr('content')),
    ogTitle: attrOrNull($('meta[property="og:title"]').attr('content')),
    ogDescription: attrOrNull($('meta[property="og:description"]').attr('content')),
    ogImage: attrOrNull($('meta[property="og:image"]').attr('content'))
  };
}

/** Every JSON-LD block on the page, flattened (arrays and @graph unwrapped). Invalid JSON is skipped. */
export function parseJsonLd($: CheerioAPI): unknown[] {
  const out: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, node) => {
    const raw = $(node).text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const push = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(push);
      else if (value && typeof value === 'object' && '@graph' in value) {
        push((value as { '@graph': unknown })['@graph']);
      } else if (value && typeof value === 'object') out.push(value);
    };
    push(parsed);
  });
  return out;
}

function typeIs(node: unknown, type: string): node is Record<string, unknown> {
  if (!node || typeof node !== 'object') return false;
  const t = (node as Record<string, unknown>)['@type'];
  return t === type || (Array.isArray(t) && t.includes(type));
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? normalizeSpace(value) : null;
}

export function faqsFromJsonLd(nodes: unknown[]): Faq[] {
  const faqs: Faq[] = [];
  for (const node of nodes) {
    if (!typeIs(node, 'FAQPage')) continue;
    const entities = node['mainEntity'];
    for (const q of Array.isArray(entities) ? entities : [entities]) {
      if (!typeIs(q, 'Question')) continue;
      const answer = q['acceptedAnswer'];
      const question = str(q['name']);
      const text =
        answer && typeof answer === 'object'
          ? str((answer as Record<string, unknown>)['text'])
          : null;
      if (question && text) faqs.push({ question, answer: text });
    }
  }
  return faqs;
}

export function breadcrumbsFromJsonLd(nodes: unknown[]): PageExtract['breadcrumbs'] {
  for (const node of nodes) {
    if (!typeIs(node, 'BreadcrumbList')) continue;
    const items = node['itemListElement'];
    if (!Array.isArray(items)) continue;
    return items
      .filter((item): item is Record<string, unknown> => typeIs(item, 'ListItem'))
      .toSorted((a, b) => Number(a['position'] ?? 0) - Number(b['position'] ?? 0))
      .map((item) => {
        const inner = item['item'];
        const url =
          str(inner) ??
          (inner && typeof inner === 'object'
            ? str(
                (inner as Record<string, unknown>)['@id'] ??
                  (inner as Record<string, unknown>)['url']
              )
            : null) ??
          '';
        const name =
          str(item['name']) ??
          (inner && typeof inner === 'object'
            ? str((inner as Record<string, unknown>)['name'])
            : null) ??
          '';
        return { name, url };
      });
  }
  return [];
}

const ITEM_HEADINGS = 'h3, h4';

/** Counter values: animated numbers render as "0+" server-side, so read data attributes too. */
function statsOf($: CheerioAPI, section: Sel): Section['stats'] {
  const stats: Section['stats'] = [];
  section.find('[data-target], [data-value], [data-count], [data-end]').each((_, node) => {
    const el = $(node);
    const value =
      el.attr('data-target') ??
      el.attr('data-value') ??
      el.attr('data-count') ??
      el.attr('data-end');
    if (!value) return;
    const label = textOf($, el.parent().find('p, span').not(el).first());
    stats.push({ value: normalizeSpace(value), label });
  });
  return stats;
}

function linkOf($: CheerioAPI, a: Sel, base: string): Link | null {
  const href = a.attr('href');
  if (!href || href.startsWith('#') || href.startsWith('javascript:')) return null;
  const label = textOf($, a) || normalizeSpace(a.attr('aria-label') ?? '');
  if (!label) return null;
  return { label, href: toSitePath(href, base) };
}

/** Same-origin links become paths; external links stay absolute. */
export function toSitePath(href: string, base: string): string {
  try {
    const url = new URL(href, base);
    const origin = new URL(base);
    const sameSite = url.hostname.replace(/^www\./, '') === origin.hostname.replace(/^www\./, '');
    if (sameSite && (url.protocol === 'https:' || url.protocol === 'http:')) {
      const path = url.pathname.replace(/\/+$/, '') || '/';
      return `${path}${url.search}`;
    }
    return url.toString();
  } catch {
    return href;
  }
}

/**
 * Turns each top-level `<section>` in `<main>` into intro text, items (content grouped under each
 * h3/h4), lists, images, CTAs and counters, in document order. This shape maps onto the block
 * library (cards, steps, personas, FAQs, CTA banners) during the import.
 */
export function parseSections($: CheerioAPI, base: string): Section[] {
  const root = $('main').first().length ? $('main').first() : $('body');
  const sections: Section[] = [];
  root.find('section').each((_, node) => {
    const section = $(node);
    if (section.parents('section').length > 0) return; // nested sections belong to their parent

    const headingEl = section.find('h1, h2').first();
    const heading = headingEl.length ? textOf($, headingEl) || null : null;

    const items: Item[] = [];
    const containers: Sel[] = [];
    section.find(ITEM_HEADINGS).each((_i, h) => {
      const title = textOf($, $(h));
      if (!title) return;
      // The item's container: the closest ancestor that holds this heading and no other item heading.
      let container = $(h).parent();
      while (
        container.length &&
        !container.is(section) &&
        container.parent().find(ITEM_HEADINGS).length === 1
      ) {
        container = container.parent();
      }
      containers.push(container);
      const text = container
        .find('p, li')
        .toArray()
        .map((p) => textOf($, $(p)))
        .filter((t) => t && t !== title);
      const img = container.find('img').first();
      const link = container.is('a') ? container : container.find('a[href]').first();
      items.push({
        title,
        text: [...new Set(text)],
        image: img.length ? imageOf($, img, base) : null,
        href:
          link.length && link.attr('href') ? toSitePath(link.attr('href') as string, base) : null
      });
    });

    // Intro: paragraphs that sit outside every item container.
    const intro = section
      .find('p')
      .toArray()
      .filter((p) => !containers.some((c) => c.is(p) || c.find(p).length > 0))
      .map((p) => textOf($, $(p)))
      .filter(Boolean);

    const lists = section
      .find('ul, ol')
      .toArray()
      .filter((list) => $(list).find(ITEM_HEADINGS).length === 0)
      .map((list) =>
        $(list)
          .children('li')
          .toArray()
          .map((li) => textOf($, $(li)))
          .filter(Boolean)
      )
      .filter((list) => list.length > 0);

    const images = uniqueBySrc(
      section
        .find('img')
        .toArray()
        .map((img) => imageOf($, $(img), base))
        .filter((m): m is MediaRef => m !== null)
    );

    const ctas = section
      .find('a[href]')
      .toArray()
      .filter(
        (a) => $(a).find(ITEM_HEADINGS).length === 0 && $(a).closest(ITEM_HEADINGS).length === 0
      )
      .map((a) => linkOf($, $(a), base))
      .filter((l): l is Link => l !== null);

    sections.push({
      index: sections.length,
      id: attrOrNull(section.attr('id')),
      heading,
      intro: [...new Set(intro)],
      items,
      lists,
      images,
      ctas: dedupeLinks(ctas),
      stats: statsOf($, section)
    });
  });
  return sections;
}

function dedupeLinks(links: Link[]): Link[] {
  const seen = new Set<string>();
  return links.filter((l) => {
    const key = `${l.label}|${l.href}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const ARTICLE_BLOCKS = 'h2, h3, h4, p, ul, ol, blockquote';

/** The first <article> in <main> as ordered headings, paragraphs, lists and quotes. */
export function parseArticle($: CheerioAPI): ArticleNode[] {
  const article = $('main article').first();
  if (!article.length) return [];
  const nodes: ArticleNode[] = [];
  article.find(ARTICLE_BLOCKS).each((_i, node) => {
    const el = $(node);
    // Skip blocks nested in another block (a <p> inside an <li> or <blockquote>).
    if (
      el.parents(ARTICLE_BLOCKS).filter((_j, parent) => article.find(parent).length > 0).length > 0
    )
      return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      const items = el
        .children('li')
        .toArray()
        .map((li) => textOf($, $(li)))
        .filter(Boolean);
      if (items.length) nodes.push({ type: tag, items });
      return;
    }
    const text = textOf($, el);
    if (!text) return;
    nodes.push({ type: tag === 'blockquote' ? 'quote' : (tag as 'h2' | 'h3' | 'h4' | 'p'), text });
  });
  return nodes.slice(0, 600);
}

export function parsePage(html: string, url: string, fetchedAt: string): PageExtract {
  const $ = load(html);
  const base = url;
  const jsonLd = parseJsonLd($);
  const main = $('main').first().length ? $('main').first() : $('body');

  const images = uniqueBySrc(
    main
      .find('img')
      .toArray()
      .map((img) => imageOf($, $(img), base))
      .filter((m): m is MediaRef => m !== null)
  );

  const internal = new Set<string>();
  const external = new Set<string>();
  main.find('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:'))
      return;
    const path = toSitePath(href, base);
    (path.startsWith('/') ? internal : external).add(path);
  });

  const h1 = $('h1').first();
  return {
    path: toSitePath(url, base),
    url,
    fetchedAt,
    meta: parseMeta($),
    h1: h1.length ? textOf($, h1) || null : null,
    breadcrumbs: breadcrumbsFromJsonLd(jsonLd),
    faqs: faqsFromJsonLd(jsonLd),
    sections: parseSections($, base),
    images,
    links: { internal: [...internal].toSorted(), external: [...external].toSorted() },
    article: parseArticle($),
    jsonLd
  };
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Site-wide chrome (logo, header links, footer) from any page; the home page is used. */
export function parseGlobal(html: string, url: string): GlobalExtract {
  const $ = load(html);
  const header = $('header').first();
  const footer = $('footer').first();

  const logoImg = header.find('img').first();
  const headerLinks = dedupeLinks(
    header
      .find('a[href]')
      .toArray()
      .map((a) => linkOf($, $(a), url))
      .filter((l): l is Link => l !== null)
  );

  const footerLinks = footer
    .find('a[href]')
    .toArray()
    .map((a) => linkOf($, $(a), url))
    .filter((l): l is Link => l !== null);

  const hrefs = footer
    .find('a[href]')
    .toArray()
    .map((a) => $(a).attr('href') ?? '');

  return {
    logo: logoImg.length ? imageOf($, logoImg, url) : null,
    headerLinks,
    footer: {
      headings: footer
        .find('h2, h3, h4')
        .toArray()
        .map((h) => textOf($, $(h)))
        .filter(Boolean),
      links: dedupeLinks(footerLinks),
      text: [
        ...new Set(
          footer
            .find('p, address, li')
            .toArray()
            .map((p) => textOf($, $(p)))
            .filter(Boolean)
        )
      ],
      images: uniqueBySrc(
        footer
          .find('img')
          .toArray()
          .map((img) => imageOf($, $(img), url))
          .filter((m): m is MediaRef => m !== null)
      ),
      emails: [
        ...new Set(
          hrefs
            .filter((h) => h.startsWith('mailto:'))
            .map((h) => h.slice(7).split('?')[0] ?? '')
            .concat(textOf($, footer).match(EMAIL) ?? [])
            .map((e) => e.toLowerCase())
            .filter(Boolean)
        )
      ],
      phones: [
        ...new Set(
          hrefs
            .filter((h) => h.startsWith('tel:'))
            .map((h) => normalizeSpace(decodeURIComponent(h.slice(4))))
        )
      ],
      socials: [
        ...new Set(
          hrefs.filter((h) =>
            /(instagram|linkedin|facebook|twitter|x\.com|youtube|github)\./i.test(h)
          )
        )
      ]
    }
  };
}
