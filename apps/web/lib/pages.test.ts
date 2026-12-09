import { describe, expect, it, vi } from 'vitest';
import { doc, ids, paragraph, text } from '@/test/fixtures';

vi.mock('next/cache', () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: false }),
  cookies: async () => ({})
}));

const { overlayPage, pageTag, pathFromSegments } = await import('./pages');

const PAGE_ID = '00000000-0000-4000-8000-0000000000b1';
const live = {
  id: PAGE_ID,
  path: '/about',
  title: 'About',
  seo: { title: null, description: null, og_image_media_id: null, noindex: false },
  sections: [],
  updated_at: '2026-11-11T00:00:00Z'
} as never;

const draftPayload = (path = '/about') => ({
  path,
  title: 'About (draft)',
  seo: { title: 'About us', description: 'D', og_image_media_id: null, noindex: false },
  sections: [
    { id: ids.s1, type: 'rich_text', hidden: false, data: { body: doc(paragraph(text('x'))) } }
  ]
});

describe('pageTag', () => {
  it('matches the publishing tags', () => {
    expect(pageTag('/')).toBe('page:home');
    expect(pageTag('/services/cloud')).toBe('page:services:cloud');
  });
});

describe('pathFromSegments', () => {
  it.each([
    [['about'], '/about'],
    [['services', 'cloud-ops'], '/services/cloud-ops']
  ])('%j → %j', (segments, path) => expect(pathFromSegments(segments)).toBe(path));

  it.each([[[]], [['About']], [['a b']], [['..']], [['x', '']], [['%2f']]])(
    'rejects %j',
    (segments) => {
      expect(pathFromSegments(segments)).toBeNull();
    }
  );
});

describe('overlayPage', () => {
  it('applies a draft of the live page matched by page id, even when the path changes', () => {
    const out = overlayPage('/about', live, [
      { entity_type: 'page', entity_key: PAGE_ID, payload: draftPayload('/about-us') }
    ]);
    expect(out?.title).toBe('About (draft)');
    expect(out?.path).toBe('/about-us');
    expect(out?.id).toBe(PAGE_ID);
    expect(out?.sections).toHaveLength(1);
  });

  it('previews a page that is not published yet by its path', () => {
    const out = overlayPage('/new', null, [
      { entity_type: 'page', entity_key: PAGE_ID, payload: draftPayload('/new') }
    ]);
    expect(out?.title).toBe('About (draft)');
  });

  it('ignores drafts of other pages and invalid drafts', () => {
    expect(
      overlayPage('/about', live, [
        { entity_type: 'page', entity_key: 'other', payload: draftPayload() }
      ])
    ).toBe(live);
    expect(
      overlayPage('/about', live, [
        { entity_type: 'page', entity_key: PAGE_ID, payload: { ...draftPayload(), path: 'About' } }
      ])
    ).toBe(live);
    expect(
      overlayPage('/nope', null, [
        { entity_type: 'page', entity_key: PAGE_ID, payload: draftPayload('/other') }
      ])
    ).toBeNull();
  });
});
