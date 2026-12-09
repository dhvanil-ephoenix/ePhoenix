import { describe, expect, it } from 'vitest';
import { breadcrumbTrail } from './breadcrumbs';
import {
  articleNode,
  breadcrumbNode,
  faqPageNode,
  faqQuestions,
  itemListNode,
  jsonLdGraph,
  organizationNode,
  schemaId,
  serializeJsonLd,
  serviceNode,
  webPageNode,
  websiteNode
} from './jsonld';
import type { SeoOrganization } from './types';

const site = 'https://www.acme.example';
const org: SeoOrganization = {
  name: 'Acme Labs',
  siteUrl: site,
  description: 'We build things.',
  logo: { url: '/media/logo.webp', width: 904, height: 140, alt: 'Acme Labs' },
  image: null,
  address: {
    streetAddress: '1 Example Road',
    addressLocality: 'Exampletown',
    addressRegion: 'Region',
    postalCode: '12345',
    addressCountry: 'IN'
  },
  telephones: ['+91 00000 00000', '+91 11111 11111'],
  emails: { sales: 'sales@acme.example', careers: 'jobs@acme.example' },
  sameAs: ['https://www.linkedin.com/company/acme']
};

describe('organizationNode', () => {
  it('is a ProfessionalService with stable ids, address, contact points and sameAs', () => {
    const node = organizationNode(org) as unknown as Record<string, unknown>;
    expect(node['@type']).toBe('ProfessionalService');
    expect(node['@id']).toBe(`${site}#organization`);
    expect(node.url).toBe(site);
    expect(node.logo).toMatchObject({
      '@type': 'ImageObject',
      '@id': `${site}#logo`,
      url: `${site}/media/logo.webp`,
      width: 904,
      height: 140
    });
    expect(node.image).toEqual({ '@id': `${site}#logo` });
    expect(node.address).toEqual({
      '@type': 'PostalAddress',
      streetAddress: '1 Example Road',
      addressLocality: 'Exampletown',
      addressRegion: 'Region',
      postalCode: '12345',
      addressCountry: 'IN'
    });
    expect(node.telephone).toBe('+91 00000 00000');
    expect(node.contactPoint).toEqual([
      {
        '@type': 'ContactPoint',
        contactType: 'sales',
        email: 'sales@acme.example',
        telephone: '+91 00000 00000'
      },
      { '@type': 'ContactPoint', contactType: 'human resources', email: 'jobs@acme.example' }
    ]);
    expect(node.sameAs).toEqual(['https://www.linkedin.com/company/acme']);
  });

  it('omits empty fields instead of emitting nulls', () => {
    const node = organizationNode({
      name: 'Acme Labs',
      siteUrl: site,
      telephones: [],
      emails: {},
      sameAs: [],
      address: { streetAddress: null }
    }) as unknown as Record<string, unknown>;
    expect(Object.keys(node).sort()).toEqual(['@id', '@type', 'name', 'url']);
  });
});

describe('websiteNode and webPageNode', () => {
  it('link to each other and to the organisation by @id', () => {
    const website = websiteNode({
      siteUrl: site,
      name: 'Acme Labs',
      language: 'en'
    }) as unknown as Record<string, unknown>;
    expect(website).toEqual({
      '@type': 'WebSite',
      '@id': `${site}#website`,
      url: site,
      name: 'Acme Labs',
      inLanguage: 'en',
      publisher: { '@id': `${site}#organization` }
    });

    const page = webPageNode({
      siteUrl: site,
      url: `${site}/about`,
      name: 'About',
      language: 'en',
      hasBreadcrumb: true,
      type: 'AboutPage',
      image: { url: '/a.png' }
    }) as unknown as Record<string, unknown>;
    expect(page['@type']).toBe('AboutPage');
    expect(page['@id']).toBe(`${site}/about#webpage`);
    expect(page.isPartOf).toEqual({ '@id': `${site}#website` });
    expect(page.about).toEqual({ '@id': `${site}#organization` });
    expect(page.breadcrumb).toEqual({ '@id': `${site}/about#breadcrumb` });
    expect(page.primaryImageOfPage).toMatchObject({
      '@id': `${site}/about#primaryimage`,
      url: `${site}/a.png`
    });
  });
});

describe('breadcrumbNode', () => {
  it('lists the trail; only earlier items carry a link', () => {
    const trail = breadcrumbTrail(site, [{ name: 'Services', path: '/services' }]);
    expect(breadcrumbNode(`${site}/services`, trail)).toEqual({
      '@type': 'BreadcrumbList',
      '@id': `${site}/services#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: site },
        { '@type': 'ListItem', position: 2, name: 'Services' }
      ]
    });
  });
});

describe('jsonLdGraph', () => {
  it('wraps nodes in one @graph and skips empty entries', () => {
    const website = websiteNode({ siteUrl: site, name: 'Acme', language: 'en' });
    expect(jsonLdGraph([website, null, undefined, false])).toEqual({
      '@context': 'https://schema.org',
      '@graph': [website]
    });
  });
});

describe('schemaId', () => {
  it('builds ids from the URL', () => {
    expect(schemaId.webpage(`${site}/x`)).toBe(`${site}/x#webpage`);
    expect(schemaId.breadcrumb(`${site}/x`)).toBe(`${site}/x#breadcrumb`);
  });
});

describe('serializeJsonLd', () => {
  it('escapes characters that could end the script element or break parsing', () => {
    const out = serializeJsonLd({ name: '</script><script>alert(1)</script> & \u2028\u2029' });
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(out).toContain('\\u003c/script\\u003e');
    expect(out).toContain('\\u0026');
    expect(out).toContain('\\u2028');
    expect(out).toContain('\\u2029');
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script> & \u2028\u2029' });
  });
});

describe('FAQ', () => {
  const entries = [
    { question: 'What do you build?', answer: 'Software.' },
    { question: '  ', answer: 'Dropped: no question.' },
    { question: 'Empty answer?', answer: ' ' },
    { question: 'what do you build?', answer: 'Duplicate question, dropped.' },
    { question: 'Where are you?', answer: 'Here.' }
  ];

  it('faqQuestions keeps only complete, distinct questions', () => {
    expect(faqQuestions(entries)).toEqual([
      {
        '@type': 'Question',
        name: 'What do you build?',
        acceptedAnswer: { '@type': 'Answer', text: 'Software.' }
      },
      {
        '@type': 'Question',
        name: 'Where are you?',
        acceptedAnswer: { '@type': 'Answer', text: 'Here.' }
      }
    ]);
  });

  it('faqPageNode links to the page and the organisation', () => {
    const node = faqPageNode(`${site}/about`, site, entries) as unknown as Record<string, unknown>;
    expect(node['@type']).toBe('FAQPage');
    expect(node['@id']).toBe(`${site}/about#faq`);
    expect(node.isPartOf).toEqual({ '@id': `${site}/about#webpage` });
    expect(node.publisher).toEqual({ '@id': `${site}#organization` });
    expect(node.mainEntity).toHaveLength(2);
  });

  it('faqPageNode is null without questions', () => {
    expect(faqPageNode(`${site}/x`, site, [{ question: '', answer: '' }])).toBeNull();
  });

  it('webPageNode can be the FAQPage itself', () => {
    const page = webPageNode({
      siteUrl: site,
      url: `${site}/faq`,
      name: 'FAQ',
      language: 'en',
      type: 'FAQPage',
      mainEntity: faqQuestions(entries)
    }) as unknown as Record<string, unknown>;
    expect(page['@type']).toBe('FAQPage');
    expect(page.mainEntity).toHaveLength(2);
  });
});

describe('serviceNode', () => {
  it('is provided by the organisation, typed by its category, without offers', () => {
    const node = serviceNode({
      siteUrl: site,
      url: `${site}/services/agents`,
      name: 'Autonomous AI Agents',
      description: 'Agents that work.',
      serviceType: 'AI & Generative Solutions',
      areaServed: ['Worldwide']
    }) as unknown as Record<string, unknown>;
    expect(node).toEqual({
      '@type': 'Service',
      '@id': `${site}/services/agents#service`,
      url: `${site}/services/agents`,
      name: 'Autonomous AI Agents',
      description: 'Agents that work.',
      serviceType: 'AI & Generative Solutions',
      provider: { '@id': `${site}#organization` },
      areaServed: ['Worldwide'],
      mainEntityOfPage: { '@id': `${site}/services/agents#webpage` }
    });
    expect(node).not.toHaveProperty('offers');
  });
});

describe('articleNode', () => {
  const base = {
    siteUrl: site,
    url: `${site}/blog/post`,
    headline: 'A post',
    datePublished: '2026-01-01T00:00:00Z',
    image: { url: '/cover.webp', width: 1200, height: 630 }
  };

  it('BlogPosting with a Person author', () => {
    const node = articleNode({
      ...base,
      type: 'BlogPosting',
      dateModified: '2026-02-01T00:00:00Z',
      author: {
        name: 'Ana',
        slug: 'ana',
        url: 'https://www.linkedin.com/in/ana',
        sameAs: ['https://www.linkedin.com/in/ana']
      },
      keywords: ['AI', 'Agents']
    }) as unknown as Record<string, unknown>;
    expect(node['@type']).toBe('BlogPosting');
    expect(node.author).toEqual({
      '@type': 'Person',
      '@id': `${site}#person-ana`,
      name: 'Ana',
      url: 'https://www.linkedin.com/in/ana',
      sameAs: ['https://www.linkedin.com/in/ana']
    });
    expect(node.publisher).toEqual({ '@id': `${site}#organization` });
    expect(node.mainEntityOfPage).toEqual({ '@id': `${site}/blog/post#webpage` });
    expect(node.dateModified).toBe('2026-02-01T00:00:00Z');
    expect(node.keywords).toBe('AI, Agents');
    expect(node.image).toMatchObject({ url: `${site}/cover.webp` });
  });

  it('Article written by the organisation; dateModified falls back to datePublished', () => {
    const node = articleNode(base) as unknown as Record<string, unknown>;
    expect(node['@type']).toBe('Article');
    expect(node.author).toEqual({ '@id': `${site}#organization` });
    expect(node.dateModified).toBe('2026-01-01T00:00:00Z');
  });

  it('caps the headline at 110 characters', () => {
    const node = articleNode({ ...base, headline: 'x'.repeat(200) }) as unknown as Record<
      string,
      unknown
    >;
    expect((node.headline as string).length).toBe(110);
  });
});

describe('itemListNode', () => {
  it('numbers the entries from 1', () => {
    expect(
      itemListNode(`${site}/services`, 'services', [
        { name: 'A', url: `${site}/services/a` },
        { name: 'B', url: `${site}/services/b` }
      ])
    ).toEqual({
      '@type': 'ItemList',
      '@id': `${site}/services#list-services`,
      numberOfItems: 2,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'A', url: `${site}/services/a` },
        { '@type': 'ListItem', position: 2, name: 'B', url: `${site}/services/b` }
      ]
    });
  });

  it('is null when empty', () => expect(itemListNode(site, 'x', [])).toBeNull());
});
