import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { historyTools, trimValue } = await import('./history');

const PAGE = '11111111-1111-4111-8111-111111111111';
const CS = '22222222-2222-4222-8222-222222222222';
const V1 = '33333333-3333-4333-8333-333333333333';
const V2 = '44444444-4444-4444-8444-444444444444';
const MEDIA = '55555555-5555-4555-8555-555555555555';

type Result = { data: unknown; error: unknown };
type Capability = 'draft' | 'publish' | 'delete' | 'leads' | 'settings';
type Handler = (
  input: unknown,
  ctx: unknown
) => Promise<{
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: Record<string, unknown>;
}>;

/** The registered handler of a tool, as the MCP server would call it. */
function call(name: string): Handler {
  const tool = historyTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  let handler: Handler | undefined;
  tool.register({
    registerTool: (_n: string, _c: unknown, cb: Handler) => {
      handler = cb;
    }
  } as unknown as Parameters<typeof tool.register>[0]);
  return handler!;
}

let answers: Result[];
let rpc: ReturnType<
  typeof vi.fn<(name: string, args?: Record<string, unknown>) => Promise<Result>>
>;

/** One row per table for .maybeSingle() reads (null: none); list reads get []. */
let singles: Record<string, unknown>;

/** A query builder: every method chains; it resolves to the table's row or an empty list. */
function query(table: string): unknown {
  let single = false;
  const proxy: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          const result = single
            ? { data: singles[table] ?? null, error: null }
            : { data: [], error: null };
          return (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
        }
        return () => {
          if (prop === 'maybeSingle') single = true;
          return proxy;
        };
      }
    }
  );
  return proxy;
}

function ctx(capabilities: Capability[] = ['draft']) {
  const db = {
    rpc,
    from: (table: string) => query(table),
    storage: { from: () => ({ move: () => Promise.resolve({ error: null }) }) }
  };
  const agent = {
    db,
    userId: 'u1',
    email: 'admin@example.com',
    clientId: 'c1',
    clientName: 'Claude',
    capabilities
  };
  return { http: { authInfo: { extra: { agent } } } };
}

/** The calls made, without the call log. */
const calls = () => rpc.mock.calls.filter(([name]) => name !== 'log_agent_call');

beforeEach(() => {
  answers = [];
  singles = {};
  rpc = vi.fn<(name: string, args?: Record<string, unknown>) => Promise<Result>>(
    async (name: string) =>
      name === 'log_agent_call'
        ? { data: null, error: null }
        : (answers.shift() ?? { data: null, error: null })
  );
});

const ok = (data: unknown): Result => ({ data, error: null });

const version = (id: string, seq: number, title: string) => ({
  id,
  seq,
  event: 'published',
  entity_type: 'page',
  entity_key: PAGE,
  payload: { title, path: '/about', seo: {}, sections: [] }
});

describe('changesets', () => {
  it('begins one and tells the model to pass its id', async () => {
    answers.push(ok(CS));
    const result = await call('begin_changeset')({ title: 'Refresh About' }, ctx());
    expect(calls()).toEqual([['begin_changeset', { p_title: 'Refresh About' }]]);
    expect(result.content[0]!.text).toContain(`changeset_id "${CS}"`);
  });

  it('labels the items of a changeset', async () => {
    answers.push(
      ok({
        id: CS,
        title: 'T',
        status: 'closed',
        items: [
          {
            entity_type: 'page',
            entity_key: PAGE,
            label: 'Page: About',
            events: ['draft', 'published'],
            first_seq: 4,
            last_seq: 5,
            before_revision_id: V1,
            after_revision_id: V2
          },
          {
            entity_type: 'global',
            entity_key: 'footer',
            label: null,
            events: ['published'],
            first_seq: 2,
            last_seq: 2,
            before_revision_id: null,
            after_revision_id: V2
          }
        ]
      })
    );
    const result = await call('get_changeset')({ id: CS }, ctx());
    expect(result.structuredContent?.items).toMatchObject([
      { kind: 'page', label: 'Page: About', before_version_id: V1, after_version_id: V2 },
      { kind: 'footer', label: 'Footer', before_version_id: null }
    ]);
  });

  it('refuses a publishing revert without the publish permission, before any change', async () => {
    const result = await call('revert_changeset')({ id: CS, mode: 'publish' }, ctx(['draft']));
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(calls()).toEqual([]);
  });

  it('reverts in the given mode with the permission', async () => {
    answers.push(ok({ id: CS, items: [] }), ok('new-cs'));
    const result = await call('revert_changeset')(
      { id: CS, mode: 'publish' },
      ctx(['draft', 'publish'])
    );
    expect(calls().at(-1)).toEqual(['revert_changeset', { p_id: CS, p_mode: 'publish' }]);
    expect(result.structuredContent).toEqual({ revert_changeset_id: 'new-cs', mode: 'publish' });
  });

  it('passes a conflict through as a conflict', async () => {
    answers.push(ok({ id: CS, items: [] }), {
      data: null,
      error: { code: 'P0409', message: 'These items changed after the changeset: Page: About.' }
    });
    const result = await call('revert_changeset')({ id: CS, mode: 'draft' }, ctx());
    expect(result.structuredContent).toEqual({
      error: { kind: 'conflict', message: 'These items changed after the changeset: Page: About.' }
    });
  });
});

describe('versions', () => {
  it('maps a singleton kind to its entity type and fixed key', async () => {
    answers.push(ok([{ id: V1, seq: 3, event: 'published' }]));
    const result = await call('list_versions')({ kind: 'footer', limit: 20 }, ctx());
    expect(calls()).toEqual([
      ['list_versions', { p_entity_type: 'global', p_entity_key: 'footer', p_limit: 20 }]
    ]);
    expect(result.structuredContent?.versions).toEqual([
      { id: V1, seq: 3, event: 'published', event_label: 'Published' }
    ]);
  });

  it('maps a keyed kind and media, and pages back', async () => {
    answers.push(ok([]), ok([{ id: V1, seq: 1, event: 'media_created' }]));
    await call('list_versions')({ kind: 'faq', key: PAGE, limit: 5, before_seq: 9 }, ctx());
    await call('list_versions')({ kind: 'media', key: MEDIA, limit: 5 }, ctx());
    expect(calls()).toEqual([
      ['list_versions', { p_entity_type: 'faq', p_entity_key: PAGE, p_limit: 5, p_before_seq: 9 }],
      ['list_versions', { p_entity_type: 'media', p_entity_key: MEDIA, p_limit: 5 }]
    ]);
  });

  it('is not_found for an item that has no versions and does not exist', async () => {
    answers.push(ok([]), ok([]));
    const faq = await call('list_versions')({ kind: 'faq', key: PAGE, limit: 5 }, ctx());
    const media = await call('list_versions')({ kind: 'media', key: MEDIA, limit: 5 }, ctx());
    expect(faq.structuredContent).toMatchObject({ error: { kind: 'not_found' } });
    expect(media.structuredContent).toEqual({
      error: { kind: 'not_found', message: 'No image with that id.' }
    });
  });

  it('gives [] for an existing image with no versions, and past the oldest version', async () => {
    singles.media = { id: MEDIA };
    answers.push(ok([]), ok([]));
    const media = await call('list_versions')({ kind: 'media', key: MEDIA, limit: 5 }, ctx());
    expect(media.structuredContent).toMatchObject({ versions: [] });
    const older = await call('list_versions')(
      { kind: 'faq', key: PAGE, limit: 5, before_seq: 1 },
      ctx()
    );
    expect(older.structuredContent).toMatchObject({ versions: [] });
  });

  it('refuses a version number past Postgres int before calling the database', async () => {
    const result = await call('list_versions')(
      { kind: 'faq', key: PAGE, limit: 5, before_seq: 2 ** 31 },
      ctx()
    );
    expect(result.structuredContent).toEqual({
      error: { kind: 'invalid', message: 'That version does not exist.' }
    });
    expect(calls()).toEqual([]);
  });

  it('refuses a keyed kind or media without a valid key', async () => {
    const page = await call('list_versions')({ kind: 'page', limit: 5 }, ctx());
    const media = await call('list_versions')({ kind: 'media', key: 'x', limit: 5 }, ctx());
    expect(page.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
    expect(media.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
    expect(calls()).toEqual([]);
  });

  it('diffs two versions of one item with readable labels', async () => {
    answers.push(ok(version(V1, 1, 'About')), ok(version(V2, 2, 'About us')));
    const result = await call('diff_versions')({ from_id: V1, to_id: V2 }, ctx());
    expect(result.structuredContent?.changes).toEqual([
      {
        field: 'Page title',
        path: ['title'],
        change: 'changed',
        before: 'About',
        after: 'About us',
        before_raw: 'About',
        after_raw: 'About us'
      }
    ]);
  });

  it('refuses to diff versions of different items', async () => {
    answers.push(
      ok({ id: V1, entity_type: 'page', entity_key: PAGE, payload: {} }),
      ok({ id: V2, entity_type: 'page', entity_key: MEDIA, payload: {} })
    );
    const result = await call('diff_versions')({ from_id: V1, to_id: V2 }, ctx());
    expect(result.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
  });

  it('refuses a publishing restore without the permission, and maps a draft restore', async () => {
    const refused = await call('restore_version')({ id: V1, mode: 'publish' }, ctx());
    expect(refused.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(calls()).toEqual([]);

    answers.push(ok({ id: V1, entity_type: 'page', entity_key: PAGE }), ok('queue-1'));
    await call('restore_version')({ id: V1, mode: 'draft', changeset_id: CS }, ctx());
    expect(calls().at(-1)).toEqual([
      'restore_version',
      { p_revision_id: V1, p_mode: 'draft', p_changeset_id: CS }
    ]);
  });

  it('lists deleted items of one kind', async () => {
    answers.push(
      ok([
        {
          revision_id: V1,
          entity_type: 'faq',
          entity_key: PAGE,
          label: 'FAQ: NDA?',
          deleted_at: 'x'
        },
        { revision_id: V2, entity_type: 'faq', entity_key: MEDIA, label: null, deleted_at: 'y' }
      ])
    );
    const result = await call('list_deleted')({ kind: 'faq', limit: 25, offset: 0 }, ctx());
    expect(calls()).toEqual([['list_deleted', { p_limit: 25, p_entity_type: 'faq' }]]);
    expect(result.structuredContent).toMatchObject({ offset: 0, next_offset: null });
    expect(result.structuredContent?.deleted).toMatchObject([
      { version_id: V1, kind: 'faq', label: 'FAQ: NDA?' },
      { version_id: V2, kind: 'faq' }
    ]);
  });
});

const deletedRow = (n: number, entity_type = 'redirect', entity_key = `/old-${n}`) => ({
  revision_id: `rev-${n}`,
  entity_type,
  entity_key,
  label: `Redirect: ${entity_key}`,
  deleted_at: 'x',
  deleted_by_name: 'someone'
});

describe('list_deleted paging and kinds', () => {
  it('pages with offset and gives next_offset after a full page', async () => {
    answers.push(ok([deletedRow(1), deletedRow(2)]), ok([deletedRow(3)]));
    const first = await call('list_deleted')({ limit: 2, offset: 0 }, ctx());
    expect(first.structuredContent).toMatchObject({ offset: 0, next_offset: 2 });
    const last = await call('list_deleted')({ limit: 2, offset: 2 }, ctx());
    expect(last.structuredContent).toMatchObject({ offset: 2, next_offset: null });
    expect(calls()).toEqual([
      ['list_deleted', { p_limit: 2 }],
      ['list_deleted', { p_limit: 2, p_offset: 2 }]
    ]);
  });

  it('takes and returns redirects and media as kinds', async () => {
    answers.push(ok([deletedRow(1)]), ok([deletedRow(2, 'media', MEDIA)]));
    const redirects = await call('list_deleted')({ kind: 'redirect', limit: 25, offset: 0 }, ctx());
    const media = await call('list_deleted')({ kind: 'media', limit: 25, offset: 0 }, ctx());
    expect(calls()).toEqual([
      ['list_deleted', { p_limit: 25, p_entity_type: 'redirect' }],
      ['list_deleted', { p_limit: 25, p_entity_type: 'media' }]
    ]);
    expect(redirects.structuredContent?.deleted).toMatchObject([
      { kind: 'redirect', key: '/old-1' }
    ]);
    expect(media.structuredContent?.deleted).toMatchObject([{ kind: 'media', key: MEDIA }]);
  });
});

describe('trimValue', () => {
  it('cuts long text and big objects, keeps short ones', () => {
    expect(trimValue('short')).toBe('short');
    expect(String(trimValue('x'.repeat(5000)))).toMatch(/… \(3000 more characters\)$/);
    expect(trimValue({ a: 'y'.repeat(5000) })).toEqual({ truncated: true, characters: 5008 });
    expect(trimValue(undefined)).toBeNull();
  });
});
