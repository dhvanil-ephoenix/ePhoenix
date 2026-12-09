import { catalog, collections } from '@ephoenix/content';
import { describe, expect, it } from 'vitest';
import {
  hitStatus,
  rowHit,
  SEARCH_SOURCES,
  searchTerm,
  titleFromLabel,
  type QueueRow
} from './core';

const draft = (over: Partial<QueueRow> = {}): QueueRow => ({
  entity_type: 'faq',
  entity_key: 'k',
  status: 'draft',
  action: 'upsert',
  publish_at: null,
  label: 'FAQ: Do you sign NDAs?',
  ...over
});

describe('searchTerm', () => {
  it('trims, collapses spaces and keeps out what breaks a filter', () => {
    expect(searchTerm('  pricing   page ')).toBe('pricing page');
    expect(searchTerm('a,b(c)"d\\e')).toBe('a b c d e');
  });

  it('waits for two characters and caps the length', () => {
    expect(searchTerm('a')).toBeNull();
    expect(searchTerm(' ( ')).toBeNull();
    expect(searchTerm('x'.repeat(200))).toHaveLength(80);
  });
});

describe('SEARCH_SOURCES', () => {
  it('covers pages, every catalogue kind and every collection, each once', () => {
    const kinds = SEARCH_SOURCES.map((source) => source.kind);
    expect(kinds[0]).toBe('page');
    expect(kinds).toEqual(
      expect.arrayContaining([...Object.keys(catalog), ...Object.keys(collections)])
    );
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});

describe('a found record', () => {
  const faqs = SEARCH_SOURCES.find((source) => source.kind === 'faq')!;

  it('links to its editor and reads its title', () => {
    const hit = rowHit(faqs, { id: 'abc', question: 'Do you sign NDAs?' }, undefined);
    expect(hit).toMatchObject({ title: 'Do you sign NDAs?', status: 'published' });
    expect(hit.url).toBe('/dashboard/content/faq/abc');
  });

  it('shows changes waiting, and a switched-off item as hidden', () => {
    expect(rowHit(faqs, { id: 'a', question: 'Q' }, draft()).status).toBe('modified');
    expect(rowHit(faqs, { id: 'a', question: 'Q', published: false }, undefined).status).toBe(
      'hidden'
    );
  });

  it('marks a draft never published, scheduled or not', () => {
    expect(hitStatus(false, draft())).toBe('draft');
    expect(
      hitStatus(false, draft({ status: 'scheduled', publish_at: '2026-12-24T09:00:00Z' }))
    ).toBe('scheduled');
  });

  it('takes a new draft title from its queue label', () => {
    expect(titleFromLabel('FAQ: Do you sign NDAs?')).toBe('Do you sign NDAs?');
    expect(titleFromLabel('FAQs')).toBe('FAQs');
    expect(titleFromLabel(null)).toBe('Untitled');
  });
});
