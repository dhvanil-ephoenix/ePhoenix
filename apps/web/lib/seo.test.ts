import type { SiteSettings } from '@ephoenix/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const settings = {
  id: 1,
  name: 'Acme Labs',
  tagline: 'Tagline',
  description: 'About Acme.',
  contact: {
    phones: ['+91 00000 00000'],
    emails: { sales: 'sales@acme.example', careers: null },
    address: {
      street: '1 Example Road',
      locality: 'Exampletown',
      region: 'Example State',
      postal_code: '380015',
      country: 'IN'
    }
  },
  socials: [{ platform: 'linkedin', url: 'https://www.linkedin.com/company/acme' }],
  theme: {},
  seo: {
    title_template: '%s | {name}',
    default_description: 'SEO default.',
    twitter_handle: '@acme'
  },
  logo_media_id: '00000000-0000-4000-8000-000000000001',
  og_image_media_id: null,
  updated_at: '2026-11-11T00:00:00Z'
} as unknown as SiteSettings;

vi.mock('./site-settings', () => ({ getSettings: async () => settings }));
vi.mock('./media', () => ({
  loadMedia: async (id: string | null) =>
    id
      ? { src: 'https://cdn.acme.example/logo.webp', width: 904, height: 140, alt: 'Acme Labs' }
      : null
}));

const { getSeoSettings, pageJsonLd, pageMetadata, siteJsonLd } = await import('./seo');
const { toSiteData } = await import('./site-data');

describe('app SEO adapters', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example');
    vi.stubEnv('NEXT_PUBLIC_SITE_ENV', 'production');
  });

  it('builds SEO settings from site_settings and the environment', async () => {
    expect(await getSeoSettings()).toEqual({
      siteName: 'Acme Labs',
      siteUrl: 'https://www.acme.example',
      titleTemplate: '%s | {name}',
      defaultDescription: 'SEO default.',
      twitterHandle: '@acme',
      defaultImage: null,
      indexable: true,
      language: 'en'
    });
  });

  it('is not indexable outside production', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ENV', 'preview');
    expect((await getSeoSettings()).indexable).toBe(false);
    expect((await pageMetadata({ path: '/' })).robots).toMatchObject({ index: false });
  });

  it('site JSON-LD has the organisation (with logo, address, contacts, sameAs) and the website', async () => {
    const graph = await siteJsonLd(toSiteData(settings));
    const [org, website] = graph['@graph'] as unknown as Record<string, unknown>[];
    expect(org).toMatchObject({
      '@type': 'ProfessionalService',
      '@id': 'https://www.acme.example#organization',
      name: 'Acme Labs',
      logo: { url: 'https://cdn.acme.example/logo.webp' },
      address: {
        '@type': 'PostalAddress',
        streetAddress: '1 Example Road',
        addressLocality: 'Exampletown',
        addressRegion: 'Example State',
        postalCode: '380015',
        addressCountry: 'IN'
      },
      sameAs: ['https://www.linkedin.com/company/acme']
    });
    expect(website).toMatchObject({
      '@type': 'WebSite',
      '@id': 'https://www.acme.example#website'
    });
  });

  it('page JSON-LD has a WebPage and a BreadcrumbList for the same URL', async () => {
    const graph = await pageJsonLd({
      path: '/services/agents',
      title: 'Agents',
      breadcrumbs: [
        { name: 'Services', path: '/services' },
        { name: 'Agents', path: '/services/agents' }
      ]
    });
    const [page, crumbs] = graph['@graph'] as unknown as Record<string, unknown>[];
    expect(page).toMatchObject({
      '@id': 'https://www.acme.example/services/agents#webpage',
      name: 'Agents',
      breadcrumb: { '@id': 'https://www.acme.example/services/agents#breadcrumb' }
    });
    expect(crumbs?.itemListElement).toHaveLength(3);
  });

  it('page metadata uses the title template and the canonical URL', async () => {
    const meta = await pageMetadata({ path: '/About/', title: 'About' });
    expect(meta.title).toEqual({ absolute: 'About | Acme Labs' });
    expect(meta.alternates?.canonical).toBe('https://www.acme.example/about');
  });

  it('adds a separate FAQPage node for FAQs on a regular page', async () => {
    const graph = await pageJsonLd({
      path: '/about',
      title: 'About',
      breadcrumbs: [{ name: 'About', path: '/about' }],
      webPageType: 'AboutPage',
      faqs: [{ question: 'Q?', answer: 'A.' }]
    });
    const nodes = graph['@graph'] as unknown as Record<string, unknown>[];
    expect(nodes.map((node) => node['@type'])).toEqual(['AboutPage', 'BreadcrumbList', 'FAQPage']);
    expect(nodes[2]?.['@id']).toBe('https://www.acme.example/about#faq');
  });

  it('makes the page itself the FAQPage when it is mainly FAQs', async () => {
    const graph = await pageJsonLd({
      path: '/help',
      title: 'Help',
      breadcrumbs: [{ name: 'Help', path: '/help' }],
      webPageType: 'FAQPage',
      faqs: [{ question: 'Q?', answer: 'A.' }]
    });
    const nodes = graph['@graph'] as unknown as Record<string, unknown>[];
    expect(nodes.map((node) => node['@type'])).toEqual(['FAQPage', 'BreadcrumbList']);
    expect(nodes[0]?.mainEntity).toHaveLength(1);
  });

  it('adds no FAQ node without FAQs', async () => {
    const graph = await pageJsonLd({
      path: '/x',
      title: 'X',
      breadcrumbs: [{ name: 'X', path: '/x' }]
    });
    expect((graph['@graph'] as unknown[]).length).toBe(2);
  });
});
