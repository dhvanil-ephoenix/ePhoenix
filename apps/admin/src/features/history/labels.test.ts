import { diffPayload, type DiffSegment } from '@ephoenix/content';
import { describe, expect, it } from 'vitest';
import {
  canRestore,
  contentAfter,
  cursorFrom,
  cursorQuery,
  defaultPair,
  describePath,
  entityName,
  eventLabel,
  labelForPath,
  mergeNameRequests,
  namesWanted,
  orderPair,
  sentenceCase,
  summarizeValue,
  timeAgo,
  versionLine,
  type VersionLike
} from './labels';

const HERO = '11111111-1111-4111-8111-111111111111';
const CTA = '22222222-2222-4222-8222-222222222222';
const CUSTOM = '33333333-3333-4333-8333-333333333333';
const ROW = '44444444-4444-4444-8444-444444444444';
const ROW_2 = '45444444-4444-4444-8444-444444444444';
const COL = '55555555-5555-4555-8555-555555555555';
const COL_A = '56555555-5555-4555-8555-555555555555';
const COL_B = '57555555-5555-4555-8555-555555555555';
const HEADING = '66666666-6666-4666-8666-666666666666';
const TEXT = '77777777-7777-4777-8777-777777777777';
const BUTTON = '88888888-8888-4888-8888-888888888888';

const richText = (text: string) => ({
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', text }] }]
  }
});

const page = () => ({
  title: 'About us',
  path: '/about',
  seo: { title: null, description: 'Who we are.', og_image_media_id: null, noindex: false },
  sections: [
    {
      id: HERO,
      type: 'hero',
      hidden: false,
      data: { headline: 'We build software', cta: { label: 'Talk to us', href: '/contact' } }
    },
    {
      id: CTA,
      type: 'cta_banner',
      hidden: false,
      data: { heading: 'Ready?', text: null, cta: { label: 'Book', href: '/contact' } }
    },
    {
      id: CUSTOM,
      type: 'custom',
      hidden: false,
      data: {
        name: 'Story',
        style: { background: 'sheet', photo: null, spacing: 'normal', width: 'normal' },
        rows: [
          {
            id: ROW,
            layout: '1',
            gap: 'normal',
            columns: [
              {
                id: COL,
                elements: [
                  { id: HEADING, type: 'heading', text: 'Our story', tag: 'h2' },
                  { id: TEXT, type: 'text', body: richText('Founded in 2015.') }
                ]
              }
            ]
          },
          {
            id: ROW_2,
            layout: '1-1',
            gap: 'normal',
            columns: [
              { id: COL_A, elements: [] },
              { id: COL_B, elements: [{ id: BUTTON, type: 'button', label: 'Go', href: '/' }] }
            ]
          }
        ]
      }
    }
  ]
});

const sec = (id: string, ...rest: DiffSegment[]): DiffSegment[] => ['sections', { id }, ...rest];

describe('labelForPath', () => {
  it('names the entity fields from the editable definition', () => {
    expect(labelForPath('page', ['title'], page())).toBe('Page title');
    expect(labelForPath('page', ['seo', 'description'], page())).toBe(
      'Search and sharing › Search description'
    );
  });

  it('names a section by its position and block label', () => {
    expect(labelForPath('page', sec(CTA), page())).toBe('Section 2 (Call-to-action banner)');
    expect(labelForPath('page', sec(CTA, 'data', 'heading'), page())).toBe(
      'Section 2 (Call-to-action banner) › Heading'
    );
    expect(labelForPath('page', sec(HERO, 'hidden'), page())).toBe('Section 1 (Hero) › Hidden');
  });

  it('walks a custom section: rows, columns when there are several, elements', () => {
    expect(labelForPath('page', sec(CUSTOM, 'data', 'name'), page())).toBe(
      'Section 3 (Custom section) › Name (for editors)'
    );
    expect(labelForPath('page', sec(CUSTOM, 'data', 'style', 'background'), page())).toBe(
      'Section 3 (Custom section) › Look › Background'
    );
    const text = sec(CUSTOM, 'data', 'rows', { id: ROW }, 'columns', { id: COL });
    expect(labelForPath('page', [...text, 'elements', { id: TEXT }, 'body'], page())).toBe(
      'Section 3 (Custom section) › Row 1 › Element 2 › Text'
    );
    const button = sec(CUSTOM, 'data', 'rows', { id: ROW_2 }, 'columns', { id: COL_B });
    expect(labelForPath('page', [...button, 'elements', { id: BUTTON }, 'label'], page())).toBe(
      'Section 3 (Custom section) › Row 2 › Column 2 › Element 1 › Label'
    );
    expect(labelForPath('page', sec(CUSTOM, 'data', 'rows', { id: ROW }, 'gap'), page())).toBe(
      'Section 3 (Custom section) › Row 1 › Space between columns'
    );
    const layout = describePath(
      'page',
      sec(CUSTOM, 'data', 'rows', { id: ROW_2 }, 'layout'),
      page()
    );
    expect(layout.label).toBe('Section 3 (Custom section) › Row 2 › Layout');
    expect(summarizeValue('1-1', layout.field)).toBe('Two halves');
  });

  it('falls back to the key in sentence case, and to no position for an unknown id', () => {
    expect(labelForPath('page', ['legacyField'], page())).toBe('Legacy field');
    expect(labelForPath('page', sec(HERO, 'data', 'extra_note'), page())).toBe(
      'Section 1 (Hero) › Extra note'
    );
    expect(labelForPath('page', ['sections', { id: 'gone' }], page())).toBe('Section');
  });

  it('names the whole item for the [] path', () => {
    expect(labelForPath('page', [], page())).toBe('Page: About us');
  });

  it('labels every entry of a real diff', () => {
    const after = page();
    after.sections[1]!.data.heading = 'Ready when you are';
    after.seo.description = 'Who we are and how we work.';
    const labels = diffPayload(page(), after).map((e) => labelForPath('page', e.path, after));
    expect(labels).toEqual([
      'Search and sharing › Search description',
      'Section 2 (Call-to-action banner) › Heading'
    ]);
  });

  it('returns the field the path ends on', () => {
    const info = describePath('page', sec(CUSTOM, 'data', 'style', 'width'), page());
    expect(info.field?.name).toBe('width');
  });
});

describe('summarizeValue', () => {
  it('shows plain values readably', () => {
    expect(summarizeValue(null)).toBe('Empty');
    expect(summarizeValue('')).toBe('Empty');
    expect(summarizeValue(true)).toBe('Yes');
    expect(summarizeValue(3)).toBe('3');
    expect(summarizeValue(['software', 'teams'])).toBe('software, teams');
    expect(summarizeValue([])).toBe('None');
  });

  it('uses option labels for a select field', () => {
    const { field } = describePath('page', sec(CUSTOM, 'data', 'style', 'width'), page());
    expect(summarizeValue('narrow', field)).toBe('Narrow (reading)');
  });

  it('summarises rich text, sections, elements and objects without JSON', () => {
    expect(summarizeValue(richText('Founded in 2015.'))).toBe('Founded in 2015.');
    expect(summarizeValue(page().sections[1])).toBe('Call-to-action banner section: Ready?');
    expect(summarizeValue({ id: HEADING, type: 'heading', text: 'Our story' })).toBe(
      'Heading: Our story'
    );
    expect(summarizeValue({ label: 'Book', href: '/contact' })).toBe('Book');
    expect(summarizeValue({ href: '/contact', noindex: true })).toBe(
      'Href: /contact; Noindex: Yes'
    );
    expect(summarizeValue([{ label: 'Home' }, { label: 'About' }])).toBe('Home, About');
  });

  it('clips long text', () => {
    const long = summarizeValue({ heading: 'x'.repeat(500) });
    expect(long.length).toBeLessThanOrEqual(140);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('sentenceCase', () => {
  it('splits camelCase and snake_case', () => {
    expect(sentenceCase('og_image_media_id')).toBe('Og image media id');
    expect(sentenceCase('phoneOrder')).toBe('Phone order');
  });
});

describe('names', () => {
  const IMG = '99999999-9999-4999-8999-999999999999';
  const FAQ_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const FAQ_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  it('shows media and refs by name when known, by short id otherwise', () => {
    const media = describePath('page', ['seo', 'og_image_media_id'], page()).field;
    expect(summarizeValue(IMG, media, { [IMG]: 'Team photo' })).toBe('Team photo');
    expect(summarizeValue(IMG, media)).toBe('Image 99999999');
    const faqs = { name: 'faqIds', label: 'FAQs', type: 'refs', collection: 'faqs' } as const;
    expect(summarizeValue([FAQ_A, FAQ_B], faqs, { [FAQ_A]: 'NDA?', [FAQ_B]: 'Price?' })).toBe(
      'NDA?, Price?'
    );
    expect(summarizeValue([FAQ_A, FAQ_B], faqs, { [FAQ_A]: 'NDA?' })).toBe('2 items');
  });

  it('collects the ids a diff shows, once, and merges requests', () => {
    const before = page();
    const after = page();
    after.seo.og_image_media_id = IMG as unknown as null;
    const entries = diffPayload(before, after);
    const wanted = namesWanted('page', entries, before, after);
    expect(wanted).toEqual({ media: [IMG], refs: [] });
    const merged = mergeNameRequests([
      wanted,
      { media: [IMG], refs: [{ collection: 'faqs', ids: [FAQ_A] }] },
      { media: [], refs: [{ collection: 'faqs', ids: [FAQ_A, FAQ_B] }] }
    ]);
    expect(merged).toEqual({ media: [IMG], refs: [{ collection: 'faqs', ids: [FAQ_A, FAQ_B] }] });
  });

  it('labels an item with no editable kind (media) in sentence case', () => {
    expect(labelForPath(null, ['alt'], { alt: 'x' })).toBe('Alt');
    expect(labelForPath(null, [], {})).toBe('Item');
  });
});

const now = new Date('2026-11-18T12:00:00Z');
const v = (seq: number, event: string, extra: Partial<VersionLike> = {}) => ({
  id: `v${seq}`,
  seq,
  event,
  via: 'admin',
  created_at: '2026-11-18T11:58:00Z',
  created_by_name: 'admin@local.test via Claude',
  ...extra
});

describe('versions in words', () => {
  it('writes a version line', () => {
    expect(versionLine(v(12, 'published'), now)).toBe(
      'v12 · Published · admin@local.test via Claude · 2 min ago'
    );
    expect(versionLine(v(3, 'published', { via: 'schedule' }), now)).toBe(
      'v3 · Published · on schedule · 2 min ago'
    );
    expect(eventLabel('media_updated')).toBe('Alt text changed');
    expect(eventLabel('something_new')).toBe('Something new');
  });

  it('says how long ago', () => {
    expect(timeAgo('2026-11-18T11:59:40Z', now)).toBe('just now');
    expect(timeAgo('2026-11-18T09:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-11-17T12:00:00Z', now)).toBe('yesterday');
    expect(timeAgo('2026-11-14T12:00:00Z', now)).toBe('4 days ago');
    expect(timeAgo('2026-10-01T12:00:00Z', now)).toMatch(/2026/);
  });

  it('restores older versions, and the newest only when it removed content', () => {
    expect(canRestore({ event: 'published' }, 0)).toBe(false);
    expect(canRestore({ event: 'published' }, 3)).toBe(true);
    expect(canRestore({ event: 'deleted' }, 0)).toBe(true);
    expect(canRestore({ event: 'discarded' }, 0)).toBe(true);
  });

  it('pairs a picked version with the newest, or the newest with the one before', () => {
    const list = [v(3, 'draft'), v(2, 'published'), v(1, 'baseline')];
    expect(defaultPair(list, 'v1')).toEqual({ before: list[2], after: list[0] });
    expect(defaultPair(list, 'v3')).toEqual({ before: list[1], after: list[0] });
    expect(defaultPair([list[0]!], 'v3')).toBeNull();
    expect(defaultPair(list, 'nope')).toBeNull();
    expect(orderPair(list[0]!, list[2]!)).toEqual({ before: list[2], after: list[0] });
  });

  it('names entities and links them to their editor', () => {
    expect(entityName('page', HERO, 'Page: About')).toEqual({
      text: 'Page: About',
      href: `/dashboard/pages/${HERO}`,
      kind: 'page'
    });
    expect(entityName('media', HERO, null)).toEqual({
      text: 'Image',
      href: '/dashboard/media',
      kind: null
    });
    expect(entityName('global', 'footer', null).kind).toBe('footer');
  });

  it('treats a delete as leaving nothing', () => {
    expect(contentAfter({ event: 'deleted', payload: { title: 'A' } })).toBeNull();
    expect(contentAfter({ event: 'published', payload: { title: 'A' } })).toEqual({ title: 'A' });
    expect(contentAfter(null)).toBeNull();
  });
});

describe('list cursors', () => {
  it('reads a cursor from the URL only when both parts are valid', () => {
    const at = '2026-11-18T10:00:00.123+00:00';
    expect(cursorFrom({ before: at, before_id: HERO })).toEqual({ at, id: HERO });
    expect(cursorFrom({ before: at })).toBeNull();
    expect(cursorFrom({ before: 'soon', before_id: HERO })).toBeNull();
    expect(cursorFrom({ before: at, before_id: 'x' })).toBeNull();
  });

  it('writes the query that continues after a row', () => {
    const query = cursorQuery({ created_at: '2026-11-18T10:00:00+00:00', id: HERO });
    expect(cursorFrom(Object.fromEntries(new URLSearchParams(query)))).toEqual({
      at: '2026-11-18T10:00:00+00:00',
      id: HERO
    });
  });
});
