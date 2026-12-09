import { fromRow } from '@ephoenix/content/fields';
import { describe, expect, it } from 'vitest';
import { buildPayload, EDITABLE, isEditableKind, kindOf, payloadIssues } from './entities';

const settings = {
  name: 'Example',
  tagline: null,
  description: null,
  contact: {
    phones: ['+91 99999 99999'],
    emails: { sales: 'a@example.com', careers: null },
    address: {
      street: '1 Example Rd',
      locality: 'Ahmedabad',
      region: 'Gujarat',
      postal_code: '380015',
      country: 'IN',
      formatted: '1 Example Rd, Ahmedabad, Gujarat 380015, India'
    }
  },
  socials: [{ platform: 'linkedin', url: 'https://www.linkedin.com/company/example' }],
  seo: {
    title_template: '%s | {name}',
    default_description: null,
    twitter_handle: null,
    google_site_verification: null,
    llms_intro: null,
    indexnow_key: null
  },
  theme: { primary: '#0d99ff', secondary: '#085c99', dark: '#1e1d28', tint: '#f3faff' },
  analytics: { ga4_id: 'G-ABC1234', gtm_id: null },
  lead_recipient: 'leads@example.com',
  logo_media_id: null,
  og_image_media_id: null
};

describe('buildPayload', () => {
  it('round-trips the settings form into the stored payload', () => {
    const form = fromRow(EDITABLE.site_settings.fields, settings);
    expect(buildPayload('site_settings', form)).toEqual({ ok: true, payload: settings });
  });

  it('names the field that is wrong', () => {
    const form = fromRow(EDITABLE.site_settings.fields, { ...settings, name: '' });
    expect(buildPayload('site_settings', form)).toEqual({
      ok: false,
      error: 'Site name is required'
    });
  });

  it('refuses a social link that is not https', () => {
    const form = fromRow(EDITABLE.site_settings.fields, {
      ...settings,
      socials: [{ platform: 'x', url: 'http://x.com/example' }]
    });
    expect(buildPayload('site_settings', form).ok).toBe(false);
  });

  it('refuses an unsafe navigation link', () => {
    const form = fromRow(EDITABLE.header_nav.fields, {
      items: [{ label: 'Bad', href: 'javascript:alert(1)' }],
      cta: null
    });
    expect(buildPayload('header_nav', form).ok).toBe(false);
  });

  it('builds a footer', () => {
    const form = fromRow(EDITABLE.footer.fields, { copyright: '© {year} {name}' });
    const result = buildPayload('footer', form);
    expect(result.ok).toBe(true);
  });
});

describe('kind lookups', () => {
  it('maps queue rows back to their screens', () => {
    expect(kindOf('global', 'footer')).toBe('footer');
    expect(kindOf('site_settings', 'singleton')).toBe('site_settings');
    expect(kindOf('redirect', '/old')).toBeNull();
    expect(isEditableKind('toString')).toBe(false);
  });
});

describe('pages and collections', () => {
  const ID = '00000000-0000-4000-8000-000000000001';
  const MEDIA = '00000000-0000-4000-8000-0000000000aa';

  it('keys pages and collections by a valid row id', async () => {
    const { entityKeyFor, editHref } = await import('./entities');
    expect(entityKeyFor('faq', ID)).toBe(ID);
    expect(entityKeyFor('faq', 'nope')).toBeNull();
    expect(entityKeyFor('footer', 'ignored')).toBe('footer');
    expect(editHref('page', ID)).toBe(`/dashboard/pages/${ID}`);
    expect(editHref('faq', ID)).toBe(`/dashboard/content/faq/${ID}`);
    expect(editHref('footer', 'footer')).toBe('/dashboard/footer');
  });

  it('labels queue rows by their title field', async () => {
    const { labelFor } = await import('./entities');
    expect(labelFor('faq', { question: 'Do you sign NDAs?' })).toBe('Question: Do you sign NDAs?');
    expect(labelFor('page', { title: 'About' })).toBe('Page: About');
    expect(labelFor('client', null)).toBe('Clients');
  });

  it('builds a collection payload with order and visibility', () => {
    const form = fromRow(EDITABLE.faq.fields, {
      question: 'Q?',
      answer: 'A.',
      sort: 3,
      published: false
    });
    expect(buildPayload('faq', form)).toEqual({
      ok: true,
      payload: { question: 'Q?', answer: 'A.', sort: 3, published: false }
    });
  });

  it('builds a page payload from its fields and section forms', async () => {
    const { blockRegistry } = await import('@ephoenix/content');
    const hero = fromRow(blockRegistry.hero.fields, {
      headline: 'Software that ships',
      highlight: 'ships',
      image: MEDIA,
      primaryCta: { label: 'Contact', href: '/contact' }
    });
    const value = {
      ...fromRow(EDITABLE.page.fields, {
        title: 'About',
        path: '/about',
        seo: { description: 'Who we are' }
      }),
      sections: [{ id: ID, type: 'hero', hidden: false, data: hero }]
    };
    const result = buildPayload('page', value);
    expect(result.ok).toBe(true);
    const payload = (result as { payload: { sections: { data: Record<string, unknown> }[] } })
      .payload;
    expect(payload.sections[0]?.data).toMatchObject({
      headline: 'Software that ships',
      eyebrow: null,
      secondaryCta: null,
      messages: [],
      proof: []
    });
  });

  it('names the section that is wrong', async () => {
    const { blockRegistry } = await import('@ephoenix/content');
    const value = {
      ...fromRow(EDITABLE.page.fields, { title: 'About', path: '/about' }),
      sections: [
        { id: ID, type: 'hero', hidden: false, data: fromRow(blockRegistry.hero.fields, {}) }
      ]
    };
    const result = buildPayload('page', value);
    expect(result).toMatchObject({ ok: false });
    expect((result as { error: string }).error).toMatch(/^Section 1 \(Hero\)/);
  });

  it('refuses a bad page path', () => {
    const value = {
      ...fromRow(EDITABLE.page.fields, { title: 'About', path: '/About Us' }),
      sections: []
    };
    expect(buildPayload('page', value).ok).toBe(false);
  });
});

/** Where each problem is, as a dotted path. */
const at = (kind: Parameters<typeof payloadIssues>[0], value: unknown) =>
  payloadIssues(kind, value).map((issue) => issue.path.join('.'));

describe('payloadIssues', () => {
  const ID = '00000000-0000-4000-8000-000000000001';

  async function pageWith(type: string, data: Record<string, unknown>) {
    const { blockRegistry, isBlockType } = await import('@ephoenix/content');
    if (!isBlockType(type)) throw new Error(type);
    return {
      ...fromRow(EDITABLE.page.fields, { title: 'About', path: '/about' }),
      sections: [{ id: ID, type, hidden: false, data: fromRow(blockRegistry[type].fields, data) }]
    };
  }

  it('is empty for a value that saves', async () => {
    const value = await pageWith('statement', { statement: 'We ship.', highlight: 'ship' });
    expect(payloadIssues('page', value)).toEqual([]);
  });

  it('puts a block rule at its field in the section', async () => {
    const value = await pageWith('statement', { statement: 'We ship.', highlight: 'never' });
    expect(at('page', value)).toEqual(['sections.0.data.highlight']);
  });

  it('puts a rule about a list at the list', async () => {
    const value = await pageWith('engagement', {
      heading: 'How we work',
      models: [
        { name: 'Fixed price', recommended: true },
        { name: 'Dedicated team', recommended: true }
      ]
    });
    expect(at('page', value)).toEqual(['sections.0.data.models']);
  });

  it('puts a rule about an item at its field in the item', async () => {
    const value = await pageWith('offices', {
      heading: 'Our offices',
      offices: [{ city: 'Ahmedabad', country: 'India', kind: 'hq', lat: 23 }]
    });
    expect(at('page', value)).toEqual(['sections.0.data.offices.0.lng']);
  });

  it('reports the form rules of every section, not only the first', async () => {
    const { blockRegistry } = await import('@ephoenix/content');
    const value = {
      ...fromRow(EDITABLE.page.fields, { title: '', path: '/about' }),
      sections: [0, 1].map((n) => ({
        id: `00000000-0000-4000-8000-00000000000${n}`,
        type: 'statement',
        hidden: false,
        data: fromRow(blockRegistry.statement.fields, {})
      }))
    };
    const paths = at('page', value);
    expect(paths).toContain('title');
    expect(paths.some((p) => p.startsWith('sections.0.'))).toBe(true);
    expect(paths.some((p) => p.startsWith('sections.1.'))).toBe(true);
  });

  it('checks an item without sections against its stored shape too', () => {
    const value = fromRow(EDITABLE.faq.fields, { question: 'Q?', answer: 'A.', sort: 1 });
    expect(payloadIssues('faq', value)).toEqual([]);
    expect(at('faq', { ...value, question: '' })).toEqual(['question']);
  });
});
