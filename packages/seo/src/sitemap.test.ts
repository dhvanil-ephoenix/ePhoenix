import { describe, expect, it } from 'vitest';
import { renderSitemapIndex, renderUrlSet, xmlEscape } from './sitemap';

const site = 'https://www.acme.example';

describe('xmlEscape', () => {
  it('escapes the five XML entities', () => {
    expect(xmlEscape(`a&b<c>d"e'f`)).toBe('a&amp;b&lt;c&gt;d&quot;e&apos;f');
  });
});

describe('renderSitemapIndex', () => {
  it('lists absolute child sitemap URLs with lastmod', () => {
    const xml = renderSitemapIndex(site, [
      { path: '/sitemaps/pages.xml', lastModified: '2026-11-01T00:00:00.000Z' },
      { path: '/sitemaps/blog.xml' }
    ]);
    expect(xml).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<sitemap><loc>https://www.acme.example/sitemaps/pages.xml</loc><lastmod>2026-11-01T00:00:00.000Z</lastmod></sitemap>' +
        '<sitemap><loc>https://www.acme.example/sitemaps/blog.xml</loc></sitemap>' +
        '</sitemapindex>'
    );
  });
});

describe('renderUrlSet', () => {
  it('renders canonical URLs, drops duplicates and clamps priority', () => {
    const xml = renderUrlSet(site, [
      { path: '/', changeFrequency: 'weekly', priority: 1.5 },
      { path: '/About/', lastModified: new Date('2026-10-01T00:00:00Z'), priority: 0.8 },
      { path: '/about' },
      { path: '/bad-date', lastModified: 'not a date', priority: -1 }
    ]);
    expect(xml).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<url><loc>https://www.acme.example</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>' +
        '<url><loc>https://www.acme.example/about</loc><lastmod>2026-10-01T00:00:00.000Z</lastmod><priority>0.8</priority></url>' +
        '<url><loc>https://www.acme.example/bad-date</loc><priority>0.0</priority></url>' +
        '</urlset>'
    );
  });
});

describe('renderUrlSet images', () => {
  it('adds image entries and the image namespace', () => {
    const xml = renderUrlSet(site, [
      {
        path: '/about',
        images: [
          { url: 'https://cdn.example/a.webp?x=1&y=2' },
          { url: 'https://cdn.example/a.webp?x=1&y=2' },
          { url: '/relative.png' }
        ]
      }
    ]);
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain(
      '<image:image><image:loc>https://cdn.example/a.webp?x=1&amp;y=2</image:loc></image:image>'
    );
    expect(xml.match(/<image:image>/g)).toHaveLength(1);
  });

  it('leaves the namespace out without images', () => {
    expect(renderUrlSet(site, [{ path: '/' }])).not.toContain('xmlns:image');
  });
});
