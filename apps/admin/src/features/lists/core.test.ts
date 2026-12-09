import { describe, expect, it } from 'vitest';
import {
  bulkSummary,
  liveKeysFor,
  liveRow,
  listSourceFor,
  newDraftRows,
  orderFor,
  parseListParams,
  type ListDraft
} from './core';

const draft = (key: string, over: Partial<ListDraft> = {}): ListDraft => ({
  id: `q-${key}`,
  entity_key: key,
  status: 'draft',
  action: 'upsert',
  payload: { question: `Question ${key}`, slug: key },
  publish_at: null,
  updated_at: '2026-12-01T10:00:00Z',
  ...over
});

describe('parseListParams', () => {
  it('reads the search, status, sort, page and page size', () => {
    expect(
      parseListParams({ q: ' pricing ', status: 'changes', sort: '-updated', page: '3', per: '50' })
    ).toEqual({ q: 'pricing', status: 'changes', sort: '-updated', page: 3, per: 50 });
  });

  it('puts anything unknown back at its default', () => {
    expect(parseListParams({ status: 'weird', sort: 'drop table', page: '-2', per: '7' })).toEqual({
      q: '',
      status: 'all',
      sort: null,
      page: 1,
      per: 25
    });
  });
});

describe('listSourceFor', () => {
  it('lists pages by path, with the path beside the title', () => {
    const pages = listSourceFor('page');
    expect(pages).toMatchObject({ table: 'pages', detailField: 'path', base: '/dashboard/pages' });
    expect(pages.defaultOrder).toEqual({ column: 'path', ascending: true });
  });

  it('gives a kind with a picture its thumbnail field, not its share image', () => {
    expect(listSourceFor('client').imageField).toBe('logo_media_id');
    expect(listSourceFor('post').imageField).toBe('cover_media_id');
    expect(listSourceFor('faq').imageField).toBeNull();
  });

  it('orders blog posts newest first and sorted kinds by their order', () => {
    expect(listSourceFor('post').defaultOrder).toEqual({
      column: 'published_at',
      ascending: false
    });
    expect(listSourceFor('faq').defaultOrder).toEqual({ column: 'sort', ascending: true });
  });
});

describe('orderFor', () => {
  const pages = listSourceFor('page');
  it('maps a column to the database, either way round', () => {
    expect(orderFor(pages, 'title')).toEqual({ column: 'title', ascending: true });
    expect(orderFor(pages, '-updated')).toEqual({ column: 'updated_at', ascending: false });
    expect(orderFor(pages, 'detail')).toEqual({ column: 'path', ascending: true });
    expect(orderFor(pages, null)).toEqual(pages.defaultOrder);
  });
});

describe('drafts never published', () => {
  const faqs = listSourceFor('faq');
  const drafts = [
    draft('a', { updated_at: '2026-12-01T10:00:00Z' }),
    draft('b', { updated_at: '2026-12-02T10:00:00Z', payload: { question: 'Pricing?' } }),
    draft('c', { status: 'scheduled', publish_at: '2026-12-24T09:00:00Z' }),
    draft('live'),
    draft('gone', { action: 'delete' })
  ];
  const existing = new Set(['live', 'gone']);
  const keys = (rows: { key: string }[]) => rows.map((r) => r.key);

  it('shows them newest first, leaving out changes to live items', () => {
    expect(
      keys(newDraftRows(faqs, drafts, existing, { q: '', status: 'all', sort: null }))
    ).toEqual(['b', 'a', 'c']);
  });

  it('finds them by search, so a new draft is never hidden', () => {
    expect(
      keys(newDraftRows(faqs, drafts, existing, { q: 'pricing', status: 'all', sort: null }))
    ).toEqual(['b']);
  });

  it('follows the status filter', () => {
    const only = (status: 'draft' | 'scheduled' | 'live' | 'changes') =>
      keys(newDraftRows(faqs, drafts, existing, { q: '', status, sort: null }));
    expect(only('draft')).toEqual(['b', 'a']);
    expect(only('scheduled')).toEqual(['c']);
    expect(only('live')).toEqual([]);
    expect(only('changes')).toEqual([]);
  });

  it('marks them as drafts, with the queue id to publish or discard', () => {
    const [row] = newDraftRows(faqs, [draft('a')], new Set(), { q: '', status: 'all', sort: null });
    expect(row).toMatchObject({
      title: 'Question a',
      isLive: false,
      queueId: 'q-a',
      url: '/dashboard/content/faq/a'
    });
    expect(row?.status.label).toBe('Draft · not live');
  });
});

describe('liveKeysFor', () => {
  const drafts = [
    draft('x'),
    draft('y', { status: 'scheduled', publish_at: '2026-12-24T09:00:00Z' }),
    draft('new')
  ];
  const existing = new Set(['x', 'y']);
  it('keeps every live row, or only those with waiting changes or a schedule', () => {
    expect(liveKeysFor('all', drafts, existing)).toBeNull();
    expect(liveKeysFor('live', drafts, existing)).toBeNull();
    expect(liveKeysFor('changes', drafts, existing)).toEqual(['x']);
    expect(liveKeysFor('scheduled', drafts, existing)).toEqual(['y']);
    expect(liveKeysFor('draft', drafts, existing)).toEqual([]);
  });
});

describe('liveRow', () => {
  const clients = listSourceFor('client');
  it('shows the waiting title, the status and the thumbnail', () => {
    const row = liveRow(
      clients,
      { id: 'c1', name: 'Old name', logo_media_id: 'm1', updated_at: '2026-11-01T00:00:00Z' },
      draft('c1', { payload: { name: 'New name', logo_media_id: 'm1' } }),
      new Map([['m1', 'https://cdn.test/logo.png']])
    );
    expect(row).toMatchObject({
      title: 'New name',
      thumb: 'https://cdn.test/logo.png',
      queueId: 'q-c1',
      isLive: true
    });
    expect(row.status.key).toBe('modified');
  });

  it('marks a switched-off item hidden, with no address on the site', () => {
    const row = liveRow(
      clients,
      { id: 'c2', name: 'Off', published: false, updated_at: '2026-11-01T00:00:00Z' },
      undefined,
      new Map()
    );
    expect(row.status.key).toBe('hidden');
    expect(row.publicPath).toBeNull();
  });
});

describe('bulkSummary', () => {
  it('says how many worked, and why the first failure did not', () => {
    expect(bulkSummary('Published', [{ ok: true }, { ok: true }])).toEqual({
      ok: true,
      message: 'Published 2 items.'
    });
    expect(
      bulkSummary('Deleted', [{ ok: true }, { ok: false, error: 'It is used on 2 pages.' }])
    ).toEqual({
      ok: false,
      message: 'Deleted 1 of 2. 1 item could not be deleted. It is used on 2 pages.'
    });
  });
});
