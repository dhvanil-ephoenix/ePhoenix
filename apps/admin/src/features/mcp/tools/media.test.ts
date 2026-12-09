import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const fetched = vi.hoisted(() => ({ fetchImage: vi.fn<(url: string) => Promise<unknown>>() }));
vi.mock('../fetch-image', () => fetched);
vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.test');
vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key-for-tests');

const { mediaTools } = await import('./media');
const { ToolError } = await import('../tool');

const ID = '11111111-1111-4111-8111-111111111111';
const CS = '22222222-2222-4222-8222-222222222222';

type Result = { data: unknown; error: unknown; count?: number };
type Capability = 'draft' | 'publish' | 'delete' | 'leads' | 'settings';
type Handler = (
  input: unknown,
  ctx: unknown
) => Promise<{
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: Record<string, unknown>;
}>;

function call(name: string): Handler {
  const tool = mediaTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  let handler: Handler | undefined;
  tool.register({
    registerTool: (_n: string, _c: unknown, cb: Handler) => {
      handler = cb;
    }
  } as unknown as Parameters<typeof tool.register>[0]);
  return handler!;
}

/** A query builder that records every call and resolves to `result`. */
function chain(result: Result, log: [string, unknown[]][]): unknown {
  const proxy: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
            Promise.resolve(result).then(resolve, reject);
        }
        return (...args: unknown[]) => {
          log.push([String(prop), args]);
          return proxy;
        };
      }
    }
  );
  return proxy;
}

let rpcAnswers: Record<string, Result>;
let tableAnswer: Result;
let queryLog: [string, unknown[]][];
let storageLog: [string, string, unknown[]][];
let storageErrors: Record<string, unknown>;
const rpc = vi.fn<(name: string, args?: Record<string, unknown>) => Promise<Result>>(
  async (name: string) =>
    name === 'log_agent_call'
      ? { data: null, error: null }
      : (rpcAnswers[name] ?? { data: null, error: null })
);

function ctx(capabilities: Capability[] = ['draft']) {
  const db = {
    rpc,
    from: (table: string) => {
      queryLog.push(['from', [table]]);
      return chain(tableAnswer, queryLog);
    },
    storage: {
      from: (bucket: string) => {
        const op =
          (name: string) =>
          (...args: unknown[]) => {
            storageLog.push([bucket, name, args]);
            return Promise.resolve({ data: {}, error: storageErrors[name] ?? null });
          };
        return { upload: op('upload'), remove: op('remove'), move: op('move') };
      }
    }
  };
  const agent = {
    db,
    userId: 'u1',
    email: null,
    clientId: 'c1',
    clientName: 'Claude',
    capabilities
  };
  return { http: { authInfo: { extra: { agent } } } };
}

const calls = () => rpc.mock.calls.filter(([name]) => name !== 'log_agent_call');
const row = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  path: '2026/11/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png',
  alt: 'Team photo',
  width: 3,
  height: 2,
  mime: 'image/png',
  bytes: 33,
  created_at: '2026-11-18T10:00:00Z',
  deleted_at: null,
  ...extra
});

beforeEach(() => {
  rpcAnswers = {};
  tableAnswer = { data: [], error: null, count: 0 };
  queryLog = [];
  storageLog = [];
  storageErrors = {};
  rpc.mockClear();
  fetched.fetchImage.mockReset();
  fetched.fetchImage.mockResolvedValue({
    bytes: new Uint8Array(33),
    mime: 'image/png',
    width: 3,
    height: 2
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('list_media', () => {
  it('never lists deleted images and searches the alt text', async () => {
    tableAnswer = { data: [row()], error: null, count: 1 };
    const result = await call('list_media')({ search: '50%', limit: 10, offset: 20 }, ctx());
    expect(queryLog).toContainEqual(['is', ['deleted_at', null]]);
    expect(queryLog).toContainEqual(['range', [20, 29]]);
    expect(queryLog).toContainEqual(['ilike', ['alt', '%50\\%%']]);
    const images = result.structuredContent?.images as Record<string, unknown>[];
    expect(images[0]).toMatchObject({ id: ID, deleted: false });
    expect(images[0]).not.toHaveProperty('path');
    expect(String(images[0]!.url)).toContain('/storage/v1/object/public/media/2026/11/');
  });

  it('lists only videos when asked, each marked with its kind', async () => {
    tableAnswer = { data: [row({ mime: 'video/mp4' })], error: null, count: 1 };
    const result = await call('list_media')({ kind: 'video', limit: 10, offset: 0 }, ctx());
    expect(queryLog).toContainEqual(['like', ['mime', 'video/%']]);
    const items = result.structuredContent?.images as Record<string, unknown>[];
    expect(items[0]).toMatchObject({ kind: 'video', mime: 'video/mp4' });
    expect(result.content?.[0]).toMatchObject({ text: expect.stringContaining('1 of 1 video.') });
  });

  it('gives next_offset while there is more, and null on the last page', async () => {
    tableAnswer = { data: [row(), row({ id: CS })], error: null, count: 3 };
    const first = await call('list_media')({ limit: 2, offset: 0 }, ctx());
    expect(first.structuredContent).toMatchObject({ total: 3, offset: 0, next_offset: 2 });
    tableAnswer = { data: [row()], error: null, count: 3 };
    const last = await call('list_media')({ limit: 2, offset: 2 }, ctx());
    expect(last.structuredContent).toMatchObject({ total: 3, offset: 2, next_offset: null });
  });

  it('answers an offset past the end with an empty page and the total', async () => {
    tableAnswer = {
      data: null,
      error: {
        code: 'PGRST103',
        message: 'Requested range not satisfiable',
        details: 'An offset of 500 was requested, but there are only 3 rows.'
      }
    };
    const result = await call('list_media')({ limit: 25, offset: 500 }, ctx());
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ total: 3, images: [], next_offset: null });
  });
});

describe('get_media', () => {
  it('returns the image with its usage, and not_found when missing', async () => {
    tableAnswer = { data: row(), error: null };
    rpcAnswers.media_usage = {
      data: [{ entity_type: 'page', entity_key: 'p', label: 'Page: About' }],
      error: null
    };
    const found = await call('get_media')({ id: ID }, ctx());
    expect(found.structuredContent).toMatchObject({ id: ID, used_in: [{ label: 'Page: About' }] });

    tableAnswer = { data: null, error: null };
    const missing = await call('get_media')({ id: ID }, ctx());
    expect(missing.structuredContent).toMatchObject({ error: { kind: 'not_found' } });
  });
});

describe('upload_media_from_url', () => {
  it('fetches safely, stores under the media path and registers in the changeset', async () => {
    rpcAnswers.register_media = { data: ID, error: null };
    const result = await call('upload_media_from_url')(
      { url: 'https://cdn.example.com/a.png', alt: ' Our team ', changeset_id: CS },
      ctx()
    );
    expect(result.isError).toBeUndefined();
    expect(fetched.fetchImage).toHaveBeenCalledWith('https://cdn.example.com/a.png');
    const [bucket, op, [path, , options]] = storageLog[0]!;
    expect([bucket, op]).toEqual(['media', 'upload']);
    expect(path).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    expect(options).toEqual({ contentType: 'image/png', upsert: false });
    expect(calls()).toEqual([
      [
        'register_media',
        {
          p_path: path,
          p_width: 3,
          p_height: 2,
          p_mime: 'image/png',
          p_bytes: 33,
          p_alt: 'Our team',
          p_changeset_id: CS
        }
      ]
    ]);
  });

  it('removes the stored file when registering fails', async () => {
    rpcAnswers.register_media = {
      data: null,
      error: { code: '42501', message: 'permission denied' }
    };
    const result = await call('upload_media_from_url')(
      { url: 'https://cdn.example.com/a.png', alt: 'Team' },
      ctx()
    );
    expect(result.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    const uploadedPath = (storageLog[0]![2] as string[])[0];
    expect(storageLog[1]).toEqual(['media', 'remove', [[uploadedPath]]]);
  });

  it('stores nothing when the download is refused or the alt text is empty', async () => {
    fetched.fetchImage.mockRejectedValueOnce(
      new ToolError('invalid', 'Only https:// image URLs are allowed.')
    );
    const refused = await call('upload_media_from_url')(
      { url: 'http://cdn.example.com/a.png', alt: 'Team' },
      ctx()
    );
    expect(refused.structuredContent).toEqual({
      error: { kind: 'invalid', message: 'Only https:// image URLs are allowed.' }
    });
    const noAlt = await call('upload_media_from_url')(
      { url: 'https://cdn.example.com/a.png', alt: '  ' },
      ctx()
    );
    expect(noAlt.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
    expect(storageLog).toEqual([]);
    expect(calls()).toEqual([]);
  });
});

describe('delete and restore', () => {
  it('needs the delete permission', async () => {
    const del = await call('delete_media')({ id: ID }, ctx(['draft']));
    const res = await call('restore_media')({ id: ID }, ctx(['draft']));
    expect(del.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(res.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(calls()).toEqual([]);
  });

  it('soft-deletes, then archives the file; restores, then moves it back', async () => {
    rpcAnswers.delete_media = { data: 'a/b.png', error: null };
    rpcAnswers.restore_media = { data: 'a/b.png', error: null };
    await call('delete_media')({ id: ID, changeset_id: CS }, ctx(['draft', 'delete']));
    await call('restore_media')({ id: ID }, ctx(['draft', 'delete']));
    expect(calls()).toEqual([
      ['delete_media', { p_media_id: ID, p_changeset_id: CS }],
      ['restore_media', { p_media_id: ID }]
    ]);
    expect(storageLog).toEqual([
      ['media', 'move', ['a/b.png', 'a/b.png', { destinationBucket: 'media-archive' }]],
      ['media-archive', 'move', ['a/b.png', 'a/b.png', { destinationBucket: 'media' }]]
    ]);
  });

  it('passes "in use" through as a conflict and moves nothing', async () => {
    rpcAnswers.delete_media = {
      data: null,
      error: { code: 'P0409', message: 'This image is in use. Remove it from those places first.' }
    };
    const result = await call('delete_media')({ id: ID }, ctx(['draft', 'delete']));
    expect(result.structuredContent).toMatchObject({ error: { kind: 'conflict' } });
    expect(storageLog).toEqual([]);
  });
});

describe('alt text and usage', () => {
  it('trims the alt text and passes the changeset', async () => {
    await call('update_media_alt')({ id: ID, alt: ' New ', changeset_id: CS }, ctx());
    expect(calls()).toEqual([
      ['update_media_alt', { p_media_id: ID, p_alt: 'New', p_changeset_id: CS }]
    ]);
  });

  it('says when an image is unused', async () => {
    rpcAnswers.media_usage = { data: [], error: null };
    const result = await call('media_usage')({ id: ID }, ctx());
    expect(result.content[0]!.text).toMatch(/^Not used anywhere/);
  });
});
