import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Database } from './database.types';
import {
  getFaqs,
  getGlobal,
  getMediaMany,
  getPageByPath,
  listPagePaths,
  getPreviewDrafts,
  getRedirects,
  getTestimonials,
  inIdOrder,
  mediaUrl
} from './queries';

type Result = { data: unknown; error: { message: string } | null };

/** A query builder whose every call returns itself and resolves to `result`. */
function fakeClient(result: Result, rpcResult: Result = result) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'limit', 'in']) builder[method] = () => builder;
  builder.maybeSingle = async () => result;
  builder.then = (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve);
  return {
    from: () => builder,
    rpc: vi.fn<(fn: string, args: unknown) => Promise<Result>>(async () => rpcResult)
  } as unknown as SupabaseClient<Database> & { rpc: ReturnType<typeof vi.fn> };
}

afterEach(() => vi.unstubAllEnvs());

describe('getGlobal', () => {
  it('returns null when the global was never published', async () => {
    await expect(getGlobal(fakeClient({ data: null, error: null }), 'footer')).resolves.toBeNull();
  });

  it('parses the stored value with its schema', async () => {
    const data = { items: [{ label: 'About', href: '/about' }], cta: null };
    await expect(
      getGlobal(fakeClient({ data: { data }, error: null }), 'header_nav')
    ).resolves.toEqual(data);
  });

  it('throws on a stored value that does not match the schema', async () => {
    const bad = { items: [{ label: 'X', href: 'javascript:alert(1)' }], cta: null };
    await expect(
      getGlobal(fakeClient({ data: { data: bad }, error: null }), 'header_nav')
    ).rejects.toThrow(/Global "header_nav" is invalid/);
  });

  it('throws on a query error', async () => {
    await expect(
      getGlobal(fakeClient({ data: null, error: { message: 'boom' } }), 'footer')
    ).rejects.toThrow('boom');
  });
});

describe('getRedirects', () => {
  it('returns the rows', async () => {
    const rows = [{ source_path: '/old', target_path: '/new', status: 301 }];
    await expect(getRedirects(fakeClient({ data: rows, error: null }))).resolves.toEqual(rows);
  });
});

describe('getPreviewDrafts', () => {
  it('calls preview_drafts with the token', async () => {
    const rows = [{ entity_type: 'global', entity_key: 'footer', payload: {} }];
    const client = fakeClient({ data: null, error: null }, { data: rows, error: null });
    await expect(getPreviewDrafts(client, 'a'.repeat(64))).resolves.toEqual(rows);
    expect(client.rpc).toHaveBeenCalledWith('preview_drafts', { p_token: 'a'.repeat(64) });
  });

  it('returns an empty list for an unknown token', async () => {
    const client = fakeClient({ data: null, error: null }, { data: [], error: null });
    await expect(getPreviewDrafts(client, 'x')).resolves.toEqual([]);
  });
});

describe('mediaUrl', () => {
  it('builds the public Storage URL with encoded segments', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54721/');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    expect(mediaUrl('2026/11/a b.png')).toBe(
      'http://127.0.0.1:54721/storage/v1/object/public/media/2026/11/a%20b.png'
    );
  });
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('collections', () => {
  it('keeps the order of the given ids and skips missing ones', () => {
    const rows = [{ id: id(1) }, { id: id(2) }, { id: id(3) }];
    expect(inIdOrder(rows, [id(3), id(9), id(1)])).toEqual([{ id: id(3) }, { id: id(1) }]);
  });

  it('returns FAQs in the order of the block', async () => {
    const rows = [
      { id: id(1), question: 'A' },
      { id: id(2), question: 'B' }
    ];
    await expect(getFaqs(fakeClient({ data: rows, error: null }), [id(2), id(1)])).resolves.toEqual(
      [rows[1], rows[0]]
    );
  });

  it('asks nothing for an empty FAQ list', async () => {
    const client = fakeClient({ data: [{ id: id(1) }], error: null });
    await expect(getFaqs(client, [])).resolves.toEqual([]);
  });

  it('treats an empty testimonial list as all, by sort', async () => {
    const rows = [{ id: id(2) }, { id: id(1) }];
    await expect(getTestimonials(fakeClient({ data: rows, error: null }), [])).resolves.toEqual(
      rows
    );
  });

  it('maps media by id', async () => {
    const rows = [{ id: id(5), path: 'a.png' }];
    const map = await getMediaMany(fakeClient({ data: rows, error: null }), [id(5), null, id(5)]);
    expect(map.get(id(5))).toEqual(rows[0]);
  });
});

describe('getPageByPath', () => {
  const row = {
    id: id(7),
    path: '/about',
    title: 'About',
    seo: { title: null, description: null, og_image_media_id: null, noindex: false },
    sections: [
      { id: id(8), type: 'quote', hidden: false, data: { quote: 'Hi', attribution: null } }
    ],
    updated_at: '2026-01-01T00:00:00Z'
  };

  it('returns the parsed page', async () => {
    await expect(getPageByPath(fakeClient({ data: row, error: null }), '/about')).resolves.toEqual(
      row
    );
  });

  it('returns null for a missing page', async () => {
    await expect(
      getPageByPath(fakeClient({ data: null, error: null }), '/nope')
    ).resolves.toBeNull();
  });

  it('drops a section that no longer matches its schema and keeps the rest', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = {
      ...row,
      sections: [
        { id: id(9), type: 'quote', hidden: false, data: {} },
        ...row.sections,
        { type: 'carousel' }
      ]
    };
    const page = await getPageByPath(fakeClient({ data: bad, error: null }), '/about');
    expect(page?.sections).toEqual(row.sections);
  });

  it('falls back to default SEO settings', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const page = await getPageByPath(
      fakeClient({ data: { ...row, seo: 'nope' }, error: null }),
      '/about'
    );
    expect(page?.seo).toEqual({
      title: null,
      description: null,
      og_image_media_id: null,
      noindex: false
    });
  });
});

describe('listPagePaths', () => {
  it('returns noindex from the SEO settings', async () => {
    const rows = [
      { path: '/', updated_at: 't', seo: { noindex: false } },
      { path: '/thanks', updated_at: 't', seo: { noindex: true } }
    ];
    await expect(listPagePaths(fakeClient({ data: rows, error: null }))).resolves.toEqual([
      { path: '/', updated_at: 't', noindex: false },
      { path: '/thanks', updated_at: 't', noindex: true }
    ]);
  });
});
