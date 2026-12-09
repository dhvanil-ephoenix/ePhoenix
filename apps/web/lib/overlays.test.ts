import type { SiteSettings } from '@ephoenix/db';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: false }),
  cookies: async () => ({})
}));

const { overlaySiteSettings } = await import('./site-settings');
const { overlayGlobal } = await import('./globals');

const live = {
  id: 1,
  name: 'Live name',
  tagline: 'Live tagline',
  description: null,
  contact: {
    phones: [],
    emails: { sales: null, careers: null },
    address: { street: null, locality: null, region: null, postal_code: null, country: null }
  },
  socials: [],
  theme: { primary: '#0d99ff', secondary: '#085c99', dark: '#1e1d28', tint: '#f3faff' },
  seo: { title_template: '%s | {name}', default_description: null, twitter_handle: null },
  logo_media_id: null,
  og_image_media_id: null,
  updated_at: '2026-11-11T00:00:00Z'
} as unknown as SiteSettings;

const draftSettings = {
  name: 'Draft name',
  tagline: null,
  description: 'Draft description',
  contact: {
    phones: [],
    emails: { sales: null, careers: null },
    address: { street: null, locality: null, region: null, postal_code: null, country: null }
  },
  socials: [],
  seo: { title_template: '%s | {name}', default_description: null, twitter_handle: null },
  theme: { primary: '#112233', secondary: '#085c99', dark: '#1e1d28', tint: '#f3faff' },
  logo_media_id: null,
  og_image_media_id: null
};

describe('overlaySiteSettings', () => {
  it('returns the live row without a settings draft', () => {
    expect(
      overlaySiteSettings(live, [{ entity_type: 'global', entity_key: 'footer', payload: {} }])
    ).toBe(live);
  });

  it('applies a valid draft but keeps id and updated_at', () => {
    const result = overlaySiteSettings(live, [
      {
        entity_type: 'site_settings',
        entity_key: 'singleton',
        payload: { ...draftSettings, id: 99 }
      }
    ]);
    expect(result.name).toBe('Draft name');
    expect(result.description).toBe('Draft description');
    expect(result.id).toBe(1);
    expect(result.updated_at).toBe('2026-11-11T00:00:00Z');
  });

  it('ignores an invalid draft', () => {
    const result = overlaySiteSettings(live, [
      {
        entity_type: 'site_settings',
        entity_key: 'singleton',
        payload: { ...draftSettings, theme: { primary: 'red' } }
      }
    ]);
    expect(result).toBe(live);
  });

  it('ignores a settings draft under another key', () => {
    expect(
      overlaySiteSettings(live, [
        { entity_type: 'site_settings', entity_key: 'other', payload: draftSettings }
      ])
    ).toBe(live);
  });
});

describe('overlayGlobal', () => {
  const liveNav = { items: [{ label: 'Live', href: '/live' }], cta: null };
  const draftNav = {
    items: [{ label: 'Draft', href: '/draft' }],
    cta: { label: 'Talk', href: '/contact' }
  };

  it('returns the live value without a matching draft', () => {
    expect(
      overlayGlobal('header_nav', liveNav, [
        { entity_type: 'global', entity_key: 'footer', payload: {} }
      ])
    ).toBe(liveNav);
  });

  it('applies a valid draft for the same key', () => {
    expect(
      overlayGlobal('header_nav', liveNav, [
        { entity_type: 'global', entity_key: 'header_nav', payload: draftNav }
      ])
    ).toEqual(draftNav);
  });

  it('previews a global that has not been published yet', () => {
    expect(
      overlayGlobal('header_nav', null, [
        { entity_type: 'global', entity_key: 'header_nav', payload: draftNav }
      ])
    ).toEqual(draftNav);
  });

  it('ignores a draft with an unsafe link', () => {
    const unsafe = { items: [{ label: 'X', href: 'javascript:alert(1)' }], cta: null };
    expect(
      overlayGlobal('header_nav', liveNav, [
        { entity_type: 'global', entity_key: 'header_nav', payload: unsafe }
      ])
    ).toBe(liveNav);
  });
});
