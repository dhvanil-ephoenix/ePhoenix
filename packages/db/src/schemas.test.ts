import { describe, expect, it } from 'vitest';
import {
  cacheTagsFor,
  redirectDraftSchema,
  siteSettingsDraftSchema,
  siteThemeSchema
} from './index';

const draft = {
  name: 'Example',
  tagline: '',
  description: null,
  contact: {
    phones: ['+91 99999 99999'],
    emails: { sales: 'sales@example.com', careers: null },
    address: {
      street: 'B-1, Example Tower',
      locality: 'Ahmedabad',
      region: 'Gujarat',
      postal_code: '380015',
      country: 'in'
    }
  },
  socials: [{ platform: 'LinkedIn', url: 'https://www.linkedin.com/company/example' }],
  seo: { title_template: '%s | {name}', default_description: null, twitter_handle: '' },
  theme: { primary: '#0d99ff', secondary: '#085c99', dark: '#1e1d28', tint: '#f3faff' },
  logo_media_id: null,
  og_image_media_id: '00000000-0000-4000-8000-000000000001'
};

describe('siteSettingsDraftSchema', () => {
  it('normalises a valid draft', () => {
    const parsed = siteSettingsDraftSchema.parse(draft);
    expect(parsed.tagline).toBeNull();
    expect(parsed.socials[0]?.platform).toBe('linkedin');
    expect(parsed.seo.twitter_handle).toBeNull();
    expect(parsed.contact.address).toEqual({
      street: 'B-1, Example Tower',
      locality: 'Ahmedabad',
      region: 'Gujarat',
      postal_code: '380015',
      country: 'IN',
      formatted: 'B-1, Example Tower, Ahmedabad, Gujarat 380015, India'
    });
  });

  it('recomputes the formatted line instead of trusting a stored one', () => {
    const parsed = siteSettingsDraftSchema.parse({
      ...draft,
      contact: {
        ...draft.contact,
        address: { ...draft.contact.address, formatted: 'Edited by hand' }
      }
    });
    expect(parsed.contact.address.formatted).not.toBe('Edited by hand');
  });

  it('allows an empty address', () => {
    const empty = { street: null, locality: '', region: null, postal_code: null, country: '' };
    const parsed = siteSettingsDraftSchema.parse({
      ...draft,
      contact: { ...draft.contact, address: empty }
    });
    expect(parsed.contact.address.formatted).toBeNull();
  });

  it.each([
    ['name', ''],
    ['contact', { ...draft.contact, phones: ['call me'] }],
    ['contact', { ...draft.contact, emails: { sales: 'nope', careers: null } }],
    ['contact', { ...draft.contact, address: { ...draft.contact.address, country: 'India' } }],
    ['socials', [{ platform: 'x', url: 'http://x.com' }]],
    ['seo', { ...draft.seo, title_template: 'No placeholder' }],
    ['seo', { ...draft.seo, twitter_handle: 'not a handle' }],
    ['theme', { ...draft.theme, tint: 'white' }],
    ['logo_media_id', 'not-a-uuid']
  ])('rejects a bad %s', (key, value) => {
    expect(siteSettingsDraftSchema.safeParse({ ...draft, [key]: value }).success).toBe(false);
  });
});

describe('siteThemeSchema', () => {
  it('drops a stored font: the font is set in code', () => {
    expect(siteThemeSchema.parse({ ...draft.theme, font: 'Poppins' })).toEqual(draft.theme);
  });
});

describe('redirectDraftSchema', () => {
  it('accepts 301 and 308 to a site path', () => {
    expect(redirectDraftSchema.safeParse({ target_path: '/new', status: 308 }).success).toBe(true);
    expect(
      redirectDraftSchema.safeParse({ target_path: 'https://x.com', status: 301 }).success
    ).toBe(false);
    expect(redirectDraftSchema.safeParse({ target_path: '/new', status: 302 }).success).toBe(false);
  });
});

describe('cacheTagsFor', () => {
  it('names the tags the public site drops', () => {
    expect(cacheTagsFor('site_settings', 'singleton')).toEqual(['site-settings']);
    expect(cacheTagsFor('global', 'footer')).toEqual(['global:footer']);
    expect(cacheTagsFor('redirect', '/old')).toEqual(['redirects']);
    expect(cacheTagsFor('page', 'x', '/')).toEqual(['pages', 'page:home']);
    expect(cacheTagsFor('page', 'x', '/services/cloud')).toEqual(['pages', 'page:services:cloud']);
    expect(cacheTagsFor('team_member', 'x')).toEqual(['team']);
  });
});

describe('Phase 4 settings', () => {
  it('accepts analytics, SEO extras and a lead recipient', () => {
    const parsed = siteSettingsDraftSchema.parse({
      ...draft,
      analytics: { ga4_id: 'G-ABC1234', gtm_id: '' },
      lead_recipient: 'leads@example.com',
      seo: {
        ...draft.seo,
        google_site_verification: 'abcDEF123_-x',
        indexnow_key: 'a'.repeat(32),
        llms_intro: ''
      }
    });
    expect(parsed.analytics).toEqual({ ga4_id: 'G-ABC1234', gtm_id: null });
    expect(parsed.seo.llms_intro).toBeNull();
    expect(parsed.lead_recipient).toBe('leads@example.com');
  });

  it('defaults analytics when missing', () => {
    expect(siteSettingsDraftSchema.parse(draft).analytics).toEqual({ ga4_id: null, gtm_id: null });
  });

  it.each([
    ['analytics', { ga4_id: 'UA-12345', gtm_id: null }],
    ['analytics', { ga4_id: null, gtm_id: 'GTM_1' }],
    ['lead_recipient', 'nobody'],
    ['seo', { ...draft.seo, indexnow_key: 'ABC' }],
    ['seo', { ...draft.seo, google_site_verification: '<meta name="x">' }]
  ])('refuses a bad %s', (key, value) => {
    expect(siteSettingsDraftSchema.safeParse({ ...draft, [key]: value }).success).toBe(false);
  });
});
