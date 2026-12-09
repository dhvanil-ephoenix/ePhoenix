import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PreviewModule from '@/lib/preview';

const draft = { enable: vi.fn<() => void>(), disable: vi.fn<() => void>(), isEnabled: false };
vi.mock('next/headers', () => ({ draftMode: async () => draft }));

const loadPreviewDrafts = vi.fn<typeof PreviewModule.loadPreviewDrafts>();
vi.mock('@/lib/preview', async (importOriginal) => ({
  ...(await importOriginal<typeof PreviewModule>()),
  loadPreviewDrafts: (token: string) => loadPreviewDrafts(token)
}));

const { GET } = await import('./route');
const { GET: EXIT_GET, POST: EXIT_POST } = await import('./exit/route');

const TOKEN = 'a'.repeat(64);
const req = (query: string, origin = 'https://www.acme.example') =>
  new Request(`${origin}/api/preview${query}`);

describe('GET /api/preview', () => {
  beforeEach(() => {
    draft.enable.mockClear();
    draft.disable.mockClear();
    loadPreviewDrafts.mockReset();
    loadPreviewDrafts.mockResolvedValue([
      { entity_type: 'global', entity_key: 'footer', payload: {} }
    ]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it.each([
    ['no token', ''],
    ['a short token', `?token=${'a'.repeat(63)}`],
    ['upper-case hex', `?token=${'A'.repeat(64)}`],
    ['non-hex characters', `?token=${'z'.repeat(64)}`],
    ['an injection attempt', `?token=${encodeURIComponent("' or 1=1 --")}`]
  ])('401s with %s, without asking the database', async (_label, query) => {
    const res = await GET(req(query));
    expect(res.status).toBe(401);
    expect(loadPreviewDrafts).not.toHaveBeenCalled();
    expect(draft.enable).not.toHaveBeenCalled();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('401s an unknown or expired token', async () => {
    loadPreviewDrafts.mockResolvedValue([]);
    const res = await GET(req(`?token=${TOKEN}&path=/about`));
    expect(res.status).toBe(401);
    expect(loadPreviewDrafts).toHaveBeenCalledWith(TOKEN);
    expect(draft.enable).not.toHaveBeenCalled();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('503s when the database check fails', async () => {
    loadPreviewDrafts.mockRejectedValue(new Error('db down'));
    const res = await GET(req(`?token=${TOKEN}`));
    expect(res.status).toBe(503);
    expect(draft.enable).not.toHaveBeenCalled();
  });

  it('enables draft mode, stores the token in a cookie and drops it from the URL', async () => {
    const res = await GET(req(`?token=${TOKEN}&path=/about`));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://www.acme.example/about');
    expect(draft.enable).toHaveBeenCalledOnce();
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`site_preview=${TOKEN}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/Max-Age=1800/);
    expect(cookie).toMatch(/Path=\//);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('does not mark the cookie Secure on plain http (local development)', async () => {
    const res = await GET(req(`?token=${TOKEN}`, 'http://localhost:3101'));
    expect(res.headers.get('set-cookie')).not.toMatch(/Secure/i);
  });

  it.each([
    ['//evil.example/x'],
    ['https://evil.example'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['/About'],
    ['/a?next=//evil'],
    ['']
  ])('falls back to / for the unsafe path %j', async (path) => {
    const res = await GET(req(`?token=${TOKEN}&path=${encodeURIComponent(path)}`));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://www.acme.example/');
  });
});

describe('/api/preview/exit', () => {
  it.each([
    ['GET', EXIT_GET],
    ['POST', EXIT_POST]
  ])(
    '%s disables draft mode, clears the cookie and returns to a safe page',
    async (method, handler) => {
      draft.disable.mockClear();
      const res = await handler(
        new Request('https://www.acme.example/api/preview/exit?path=/about', { method })
      );
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toBe('https://www.acme.example/about');
      expect(draft.disable).toHaveBeenCalledOnce();
      expect(res.headers.get('set-cookie')).toMatch(/site_preview=;.*Max-Age=0/i);
    }
  );

  it('never redirects off-site', async () => {
    const res = await EXIT_GET(
      new Request('https://www.acme.example/api/preview/exit?path=//evil.example')
    );
    expect(res.headers.get('location')).toBe('https://www.acme.example/');
  });
});
