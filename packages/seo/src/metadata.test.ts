import { describe, expect, it } from 'vitest';
import { applyTitleTemplate, buildMetadata, twitterHandle, withQuery } from './metadata';
import type { SeoSettings } from './types';

const settings: SeoSettings = {
  siteName: 'Acme Labs',
  siteUrl: 'https://www.acme.example',
  titleTemplate: '%s | {name}',
  defaultDescription: 'Default description.',
  twitterHandle: 'acme',
  defaultImage: { url: '/og.png', width: 1200, height: 630, alt: 'Acme' },
  indexable: true,
  language: 'en'
};

describe('applyTitleTemplate', () => {
  it.each([
    ['%s | {name}', 'About | Acme Labs'],
    ['{title} — {name}', 'About — Acme Labs'],
    ['{name}: %s', 'Acme Labs: About'],
    ['no slot here', 'About | Acme Labs']
  ])('%j', (template, expected) => {
    expect(applyTitleTemplate(template, 'About', 'Acme Labs')).toBe(expected);
  });

  it('keeps a title that already names the site as it is', () => {
    expect(applyTitleTemplate('%s | {name}', 'AI Development | Acme Labs', 'Acme Labs')).toBe(
      'AI Development | Acme Labs'
    );
    expect(applyTitleTemplate('{name}: %s', 'Welcome to ACME LABS', 'Acme Labs')).toBe(
      'Welcome to ACME LABS'
    );
  });
});

describe('twitterHandle', () => {
  it.each([
    ['acme', '@acme'],
    ['@acme', '@acme'],
    ['  @@acme ', '@acme'],
    [null, undefined],
    ['', undefined],
    ['not a handle!', undefined],
    ['waytoolonghandle_x', undefined]
  ])('%j → %j', (input, expected) => expect(twitterHandle(input)).toBe(expected));
});

describe('buildMetadata', () => {
  it('builds title, canonical, OG and Twitter for a page', () => {
    const meta = buildMetadata({
      settings,
      path: '/About/',
      title: 'About us',
      description: 'About text'
    });
    expect(meta.title).toEqual({ absolute: 'About us | Acme Labs' });
    expect(meta.description).toBe('About text');
    expect(meta.alternates?.canonical).toBe('https://www.acme.example/about');
    expect(meta.openGraph).toMatchObject({
      type: 'website',
      url: 'https://www.acme.example/about',
      siteName: 'Acme Labs',
      title: 'About us | Acme Labs',
      locale: 'en',
      images: [{ url: 'https://www.acme.example/og.png', width: 1200, height: 630, alt: 'Acme' }]
    });
    expect(meta.twitter).toMatchObject({
      card: 'summary_large_image',
      site: '@acme',
      images: ['https://www.acme.example/og.png']
    });
    expect(meta.robots).toMatchObject({ index: true, follow: true });
    expect(meta.metadataBase?.toString()).toBe('https://www.acme.example/');
  });

  it('uses the site name and default description on the home page', () => {
    const meta = buildMetadata({ settings, path: '/' });
    expect(meta.title).toEqual({ absolute: 'Acme Labs' });
    expect(meta.description).toBe('Default description.');
    expect(meta.alternates?.canonical).toBe('https://www.acme.example');
  });

  it('prefers a page image over the default', () => {
    const meta = buildMetadata({
      settings,
      path: '/x',
      image: { url: 'https://cdn.acme.example/x.png', alt: 'X' }
    });
    expect(meta.openGraph?.images).toEqual([{ url: 'https://cdn.acme.example/x.png', alt: 'X' }]);
  });

  it('uses a summary card without any image', () => {
    const meta = buildMetadata({ settings: { ...settings, defaultImage: null }, path: '/' });
    expect(meta.twitter).toMatchObject({ card: 'summary' });
    expect(meta.openGraph).not.toHaveProperty('images');
  });

  it('sets noindex for a page', () => {
    expect(buildMetadata({ settings, path: '/x', noindex: true }).robots).toMatchObject({
      index: false,
      follow: true
    });
  });

  it('sets noindex everywhere on a non-production deployment', () => {
    expect(
      buildMetadata({ settings: { ...settings, indexable: false }, path: '/' }).robots
    ).toMatchObject({ index: false });
  });

  it('adds article dates only for articles', () => {
    const article = buildMetadata({
      settings,
      path: '/blog/x',
      type: 'article',
      publishedTime: '2026-01-01T00:00:00Z',
      modifiedTime: '2026-02-01T00:00:00Z'
    });
    expect(article.openGraph).toMatchObject({
      type: 'article',
      publishedTime: '2026-01-01T00:00:00Z',
      modifiedTime: '2026-02-01T00:00:00Z'
    });
    const page = buildMetadata({ settings, path: '/x', publishedTime: '2026-01-01T00:00:00Z' });
    expect(page.openGraph).not.toHaveProperty('publishedTime');
  });

  it('omits the Twitter site for an invalid handle', () => {
    const meta = buildMetadata({
      settings: { ...settings, twitterHandle: 'bad handle' },
      path: '/'
    });
    expect(meta.twitter).not.toHaveProperty('site');
  });
});

describe('pagination canonical', () => {
  it('withQuery sorts parameters and drops empty ones', () => {
    expect(withQuery('https://x.example/blog', { page: '2', b: '', a: null })).toBe(
      'https://x.example/blog?page=2'
    );
    expect(withQuery('https://x.example/blog', {})).toBe('https://x.example/blog');
  });

  it('page 2 of a listing has its own canonical and og:url', () => {
    const meta = buildMetadata({ settings, path: '/blog', title: 'Blog', query: { page: '2' } });
    expect(meta.alternates?.canonical).toBe('https://www.acme.example/blog?page=2');
    expect(meta.openGraph).toMatchObject({ url: 'https://www.acme.example/blog?page=2' });
  });
});
