import { revalidateTag } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn<typeof revalidateTag>() }));

const invalidate = vi.fn<() => void>();
vi.mock('@/lib/redirect-store', () => ({ redirectStore: () => ({ invalidate }) }));

const SECRET = 'a'.repeat(64);
const ENDPOINT = 'http://localhost:3101/api/revalidate';

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

const authed = (body: unknown) => request(body, { 'x-revalidate-secret': SECRET });

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    vi.mocked(revalidateTag).mockClear();
    vi.stubEnv('REVALIDATE_SECRET', SECRET);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('500: not configured', () => {
    it('when REVALIDATE_SECRET is missing', async () => {
      vi.stubEnv('REVALIDATE_SECRET', '');
      const res = await POST(authed({ tags: ['site-settings'] }));
      expect(res.status).toBe(500);
      expect(revalidateTag).not.toHaveBeenCalled();
    });

    it('when REVALIDATE_SECRET is shorter than 32 characters', async () => {
      vi.stubEnv('REVALIDATE_SECRET', 'short');
      const res = await POST(
        request({ tags: ['site-settings'] }, { 'x-revalidate-secret': 'short' })
      );
      expect(res.status).toBe(500);
      expect(revalidateTag).not.toHaveBeenCalled();
    });
  });

  describe('401: wrong secret', () => {
    it.each([
      ['no header', {}],
      ['an empty header', { 'x-revalidate-secret': '' }],
      ['a wrong secret of the same length', { 'x-revalidate-secret': 'b'.repeat(64) }],
      ['a prefix of the secret', { 'x-revalidate-secret': SECRET.slice(0, 32) }],
      ['the secret plus extra characters', { 'x-revalidate-secret': `${SECRET}x` }]
    ])('with %s', async (_label, headers) => {
      const res = await POST(request({ tags: ['site-settings'] }, headers));
      expect(res.status).toBe(401);
      expect(revalidateTag).not.toHaveBeenCalled();
    });

    it('checks the secret before reading the body', async () => {
      const res = await POST(request('not json', { 'x-revalidate-secret': 'wrong' }));
      expect(res.status).toBe(401);
    });
  });

  describe('400: invalid body', () => {
    it.each([
      ['not JSON', 'not json'],
      ['no tags', {}],
      ['tags is not an array', { tags: 'site-settings' }],
      ['an empty list', { tags: [] }],
      ['more than 20 tags', { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }],
      ['an upper-case tag', { tags: ['Site-Settings'] }],
      ['a tag with a slash', { tags: ['pages/home'] }],
      ['a tag with a space', { tags: ['site settings'] }],
      ['a 65-character tag', { tags: ['a'.repeat(65)] }],
      ['a non-string tag', { tags: [42] }]
    ])('with %s', async (_label, body) => {
      const res = await POST(authed(body));
      expect(res.status).toBe(400);
      expect(revalidateTag).not.toHaveBeenCalled();
    });
  });

  it('413 when the body is larger than 4 KB', async () => {
    const res = await POST(authed({ tags: ['site-settings'], pad: 'x'.repeat(5000) }));
    expect(res.status).toBe(413);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  describe('redirect map', () => {
    it('drops the in-memory redirect map when redirects are revalidated', async () => {
      invalidate.mockClear();
      await POST(authed({ tags: ['redirects'] }));
      expect(invalidate).toHaveBeenCalledOnce();
    });

    it('keeps it for other tags', async () => {
      invalidate.mockClear();
      await POST(authed({ tags: ['site-settings', 'global:footer'] }));
      expect(invalidate).not.toHaveBeenCalled();
    });
  });

  describe('200: success', () => {
    it('expires each tag immediately and lists them', async () => {
      const res = await POST(authed({ tags: ['site-settings', 'page:home'] }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ revalidated: ['site-settings', 'page:home'] });
      expect(revalidateTag).toHaveBeenCalledTimes(2);
      expect(revalidateTag).toHaveBeenCalledWith('site-settings', { expire: 0 });
      expect(revalidateTag).toHaveBeenCalledWith('page:home', { expire: 0 });
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('accepts the global tags publishing sends, underscores included', async () => {
      const res = await POST(authed({ tags: ['global:header_nav', 'global:footer'] }));
      expect(res.status).toBe(200);
      expect(revalidateTag).toHaveBeenCalledWith('global:header_nav', { expire: 0 });
    });

    it('revalidates a repeated tag once', async () => {
      const res = await POST(authed({ tags: ['site-settings', 'site-settings'] }));
      expect(await res.json()).toEqual({ revalidated: ['site-settings'] });
      expect(revalidateTag).toHaveBeenCalledTimes(1);
    });

    it('accepts exactly 20 tags of 64 characters', async () => {
      const tags = Array.from({ length: 20 }, (_, i) => `${i}`.padStart(64, 'a'));
      const res = await POST(authed({ tags }));
      expect(res.status).toBe(200);
      expect(revalidateTag).toHaveBeenCalledTimes(20);
    });
  });
});
