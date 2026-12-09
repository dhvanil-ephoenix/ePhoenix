import { describe, expect, it, vi } from 'vitest';
import { buildRedirectMap, canonicalPath, createRedirectStore, resolveRedirect } from './redirects';

describe('canonicalPath', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['/About', '/about'],
    ['/about/', '/about'],
    ['/services//ai///', '/services/ai'],
    ['//', '/'],
    ['/caf%C3%A9', '/caf%c3%a9']
  ])('%j → %j', (input, expected) => expect(canonicalPath(input)).toBe(expected));
});

describe('buildRedirectMap', () => {
  it('keeps valid rows and drops invalid ones', () => {
    const map = buildRedirectMap([
      { source_path: '/old', target_path: '/new', status: 301 },
      { source_path: '/moved', target_path: '/there', status: 308 },
      { source_path: '/bad-status', target_path: '/x', status: 302 },
      { source_path: 'https://evil.example', target_path: '/x', status: 301 },
      { source_path: '/to-external', target_path: 'https://evil.example', status: 301 },
      { source_path: '/protocol-relative', target_path: '//evil.example', status: 301 },
      { source_path: '/same', target_path: '/same', status: 301 },
      { source_path: '/', target_path: '/home', status: 301 },
      null,
      'garbage'
    ]);
    expect([...map.entries()]).toEqual([
      ['/old', { path: '/new', status: 301 }],
      ['/moved', { path: '/there', status: 308 }]
    ]);
  });
});

describe('resolveRedirect', () => {
  const map = buildRedirectMap([
    { source_path: '/old', target_path: '/new', status: 301 },
    { source_path: '/a', target_path: '/b', status: 301 },
    { source_path: '/b', target_path: '/c', status: 308 },
    { source_path: '/loop-1', target_path: '/loop-2', status: 301 },
    { source_path: '/loop-2', target_path: '/loop-1', status: 301 }
  ]);

  it('serves canonical paths with no redirect as they are', () => {
    expect(resolveRedirect('/about', map)).toBeNull();
    expect(resolveRedirect('/', map)).toBeNull();
  });

  it('308s a non-canonical path to its canonical form', () => {
    expect(resolveRedirect('/About/', map)).toEqual({ path: '/about', status: 308 });
  });

  it('applies a stored redirect with its status', () => {
    expect(resolveRedirect('/old', map)).toEqual({ path: '/new', status: 301 });
  });

  it('combines canonicalisation and a redirect into one hop', () => {
    expect(resolveRedirect('/OLD/', map)).toEqual({ path: '/new', status: 301 });
  });

  it('follows a chain to the final target; any 308 makes it 308', () => {
    expect(resolveRedirect('/a', map)).toEqual({ path: '/c', status: 308 });
  });

  it('stops on a loop without redirecting back to the start', () => {
    expect(resolveRedirect('/loop-1', map)).toEqual({ path: '/loop-2', status: 301 });
  });
});

describe('createRedirectStore', () => {
  const rows = [{ source_path: '/old', target_path: '/new', status: 301 }];

  it('loads once and reuses the map within the TTL', async () => {
    let time = 0;
    const load = vi.fn<() => Promise<readonly unknown[]>>(async () => rows);
    const store = createRedirectStore({ load, ttlMs: 1000, retryMs: 100, now: () => time });
    expect((await store.get()).get('/old')).toEqual({ path: '/new', status: 301 });
    time = 999;
    await store.get();
    expect(load).toHaveBeenCalledTimes(1);
    time = 1000;
    await store.get();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one load between concurrent requests', async () => {
    const load = vi.fn<() => Promise<readonly unknown[]>>(async () => rows);
    const store = createRedirectStore({ load, ttlMs: 1000, retryMs: 100, now: () => 0 });
    await Promise.all([store.get(), store.get(), store.get()]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reloads after invalidate()', async () => {
    const load = vi.fn<() => Promise<readonly unknown[]>>(async () => rows);
    const store = createRedirectStore({ load, ttlMs: 1000, retryMs: 100, now: () => 0 });
    await store.get();
    store.invalidate();
    await store.get();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('returns an empty map on failure and retries after retryMs', async () => {
    let time = 0;
    const onError = vi.fn<(error: unknown) => void>();
    const load = vi
      .fn<() => Promise<readonly unknown[]>>()
      .mockRejectedValueOnce(new Error('db down'));
    load.mockResolvedValue(rows);
    const store = createRedirectStore({
      load,
      ttlMs: 1000,
      retryMs: 100,
      now: () => time,
      onError
    });
    expect((await store.get()).size).toBe(0);
    expect(onError).toHaveBeenCalledOnce();
    time = 50;
    expect((await store.get()).size).toBe(0);
    time = 100;
    expect((await store.get()).size).toBe(1);
  });

  it('ignores a load that finishes after invalidate()', async () => {
    let resolveFirst: (value: readonly unknown[]) => void = () => {};
    const load = vi
      .fn<() => Promise<readonly unknown[]>>()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValue([{ source_path: '/fresh', target_path: '/x', status: 301 }]);
    const store = createRedirectStore({ load, ttlMs: 1000, retryMs: 100, now: () => 0 });
    const stale = store.get();
    store.invalidate();
    resolveFirst(rows);
    await stale;
    const fresh = await store.get();
    expect(fresh.has('/fresh')).toBe(true);
    expect(fresh.has('/old')).toBe(false);
  });
});
