import type { SiteSettings } from '@ephoenix/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  googleSiteVerification,
  indexNowKey,
  llmsIntro,
  parseAnalytics,
  parseContact,
  parseSeo,
  parseSocials,
  platformLabel,
  toSiteData
} from './site-data';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const contact = {
  phones: ['+91 00000 00000'],
  emails: { sales: 'sales@acme.example', careers: null },
  address: {
    street: '1 Example Road',
    locality: 'Exampletown',
    region: 'Example State',
    postal_code: '380015',
    country: 'IN'
  }
};

describe('parseContact', () => {
  it('maps a valid contact', () => {
    expect(parseContact(contact)).toEqual({
      phones: ['+91 00000 00000'],
      emails: { sales: 'sales@acme.example', careers: null },
      addressText: '1 Example Road, Exampletown, Example State 380015, India',
      address: {
        streetAddress: '1 Example Road',
        addressLocality: 'Exampletown',
        addressRegion: 'Example State',
        postalCode: '380015',
        addressCountry: 'IN'
      }
    });
  });

  it('has no address when every part is empty', () => {
    const empty = { street: null, locality: null, region: null, postal_code: null, country: null };
    expect(parseContact({ ...contact, address: empty })).toMatchObject({
      addressText: null,
      address: null
    });
  });

  it('falls back to an empty contact when the column is invalid', () => {
    expect(parseContact({ phones: ['javascript:1'], emails: {}, address: null })).toEqual({
      phones: [],
      emails: { sales: null, careers: null },
      addressText: null,
      address: null
    });
    expect(console.error).toHaveBeenCalled();
  });
});

describe('parseSocials', () => {
  it('keeps https profiles', () => {
    expect(
      parseSocials([{ platform: 'LinkedIn', url: 'https://www.linkedin.com/company/acme' }])
    ).toEqual([{ platform: 'linkedin', url: 'https://www.linkedin.com/company/acme' }]);
  });

  it.each([[[{ platform: 'x', url: 'javascript:alert(1)' }]], ['nope'], [null]])(
    'rejects %j',
    (value) => {
      expect(parseSocials(value)).toEqual([]);
    }
  );
});

describe('parseSeo', () => {
  it('maps a valid seo column', () => {
    expect(
      parseSeo({ title_template: '%s · {name}', default_description: 'D', twitter_handle: '@acme' })
    ).toEqual({
      titleTemplate: '%s · {name}',
      defaultDescription: 'D',
      twitterHandle: '@acme'
    });
  });

  it('falls back to defaults when invalid', () => {
    expect(
      parseSeo({ title_template: 'no slot', default_description: null, twitter_handle: null })
    ).toEqual({
      titleTemplate: '%s | {name}',
      defaultDescription: null,
      twitterHandle: null
    });
  });
});

describe('platformLabel', () => {
  it.each([
    ['linkedin', 'LinkedIn'],
    ['twitter', 'X'],
    ['mastodon', 'Mastodon']
  ])('%j → %j', (key, label) => expect(platformLabel(key)).toBe(label));
});

describe('toSiteData', () => {
  it('collects the typed fields', () => {
    const row = {
      id: 1,
      name: 'Acme Labs',
      tagline: '  ',
      description: 'We build.',
      contact,
      socials: [],
      theme: {},
      seo: { title_template: '%s | {name}', default_description: null, twitter_handle: null },
      logo_media_id: null,
      og_image_media_id: null,
      updated_at: '2026-11-11T00:00:00Z'
    } as unknown as SiteSettings;
    const data = toSiteData(row);
    expect(data.name).toBe('Acme Labs');
    expect(data.tagline).toBeNull();
    expect(data.description).toBe('We build.');
    expect(data.contact.phones).toEqual(['+91 00000 00000']);
  });
});

describe('Phase 4 settings', () => {
  it('reads the verification token, llms intro and IndexNow key', () => {
    const seo = {
      google_site_verification: 'abc-DEF_123456',
      llms_intro: '  We build.  ',
      indexnow_key: 'a'.repeat(32)
    };
    expect(googleSiteVerification(seo)).toBe('abc-DEF_123456');
    expect(llmsIntro(seo)).toBe('We build.');
    expect(indexNowKey(seo)).toBe('a'.repeat(32));
  });

  it('drops invalid values one by one', () => {
    const seo = {
      google_site_verification: '"><script>',
      llms_intro: '',
      indexnow_key: 'A'.repeat(32)
    };
    expect(googleSiteVerification(seo)).toBeNull();
    expect(llmsIntro(seo)).toBeNull();
    expect(indexNowKey(seo)).toBeNull();
    expect(indexNowKey(null)).toBeNull();
  });

  it('accepts only well-formed analytics ids', () => {
    expect(parseAnalytics({ ga4_id: 'G-ABC123XYZ', gtm_id: 'GTM-AB12CD' })).toEqual({
      ga4Id: 'G-ABC123XYZ',
      gtmId: 'GTM-AB12CD'
    });
    expect(parseAnalytics({ ga4_id: "G-1');alert(1);//", gtm_id: 'UA-123' })).toEqual({
      ga4Id: null,
      gtmId: null
    });
    expect(parseAnalytics(undefined)).toEqual({ ga4Id: null, gtmId: null });
  });
});
