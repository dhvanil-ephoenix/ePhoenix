import { describe, expect, it } from 'vitest';
import { statusOf } from './status';

const draft = (
  over: Partial<{ status: 'draft' | 'scheduled'; action: 'upsert' | 'delete' }> = {}
) => ({
  status: 'draft' as const,
  action: 'upsert' as const,
  publishAt: null,
  ...over
});

describe('statusOf', () => {
  it.each([
    [{ isLive: true, draft: null }, 'published', 'Live'],
    [{ isLive: false, draft: draft() }, 'draft', 'Draft · not live'],
    [{ isLive: true, draft: draft() }, 'modified', 'Unpublished changes'],
    [{ isLive: true, draft: draft({ action: 'delete' }) }, 'deleting', 'Deleting'],
    [{ isLive: true, hidden: true, draft: null }, 'hidden', 'Hidden'],
    [{ isLive: false, draft: null }, 'unpublished', 'Not live']
  ] as const)('%o is %s', (input, key, label) => {
    const status = statusOf(input);
    expect(status.key).toBe(key);
    expect(status.label).toBe(label);
    expect(status.detail).toMatch(/\.$/);
  });

  it('puts a scheduled draft first, with its time', () => {
    const status = statusOf({
      isLive: true,
      draft: { status: 'scheduled', action: 'upsert', publishAt: '2026-12-24T09:00:00Z' }
    });
    expect(status.key).toBe('scheduled');
    expect(status.detail).toMatch(/^Publishes on /);
  });

  it('shows changes waiting on a hidden item as modified, not hidden', () => {
    expect(statusOf({ isLive: true, hidden: true, draft: draft() }).key).toBe('modified');
  });
});
