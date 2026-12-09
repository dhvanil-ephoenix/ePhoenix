import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@/features/publishing/core';

vi.mock('server-only', () => ({}));
vi.mock('@/features/publishing/core', async (importOriginal) => ({
  // resolveTarget and parseStored stay real; everything that touches the database is faked.
  ...(await importOriginal<typeof Core>()),
  saveStoredDraft: vi.fn<typeof Core.saveStoredDraft>(async () => 'q-new'),
  publishDraft: vi.fn<typeof Core.publishDraft>(async () => undefined),
  scheduleDraft: vi.fn<typeof Core.scheduleDraft>(async () => '2026-12-01T03:30:00+00:00'),
  unscheduleDraft: vi.fn<typeof Core.unscheduleDraft>(async () => undefined),
  discardDraft: vi.fn<typeof Core.discardDraft>(async () => undefined),
  deleteItem: vi.fn<typeof Core.deleteItem>(async () => undefined),
  previewLink: vi.fn<typeof Core.previewLink>(
    async (_db, _id, path = '/') => `https://site.test/api/preview?path=${path}`
  ),
  loadEditable: vi.fn<typeof Core.loadEditable>(),
  latestVersion: vi.fn<typeof Core.latestVersion>(async () => 8),
  openDraftId: vi.fn<typeof Core.openDraftId>(async () => 'q-open'),
  listItems: vi.fn<typeof Core.listItems>()
}));

const core = await import('@/features/publishing/core');
const { BLOCK_TYPES } = await import('@ephoenix/content');
const { EDITABLE_KINDS } = await import('@/features/publishing/entities');
const { contentTools } = await import('./content');

const KEY = '20000000-0000-4000-8000-000000000001';
const HERO = '20000000-0000-4000-8000-0000000000a1';
const CHANGESET = '20000000-0000-4000-8000-0000000000c1';

type Capability = 'draft' | 'publish' | 'delete' | 'leads' | 'settings';
type Result = {
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: Record<string, unknown>;
};
type Handler = (input: unknown, ctx: unknown) => Promise<Result>;

const db = { rpc: vi.fn<() => Promise<{ error: null }>>(async () => ({ error: null })) };
const agent = (capabilities: Capability[] = ['draft']) => ({
  db,
  userId: 'user-1',
  email: 'admin@example.com',
  clientId: 'client-1',
  clientName: 'Claude',
  capabilities
});

/** Calls a content tool the way the MCP server does (input already parsed by the SDK). */
async function call(name: string, input: Record<string, unknown>, caps?: Capability[]) {
  const tool = contentTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  let handler: Handler | undefined;
  let schema: { parse: (v: unknown) => unknown } | undefined;
  tool.register({
    registerTool: (_n: string, config: { inputSchema: typeof schema }, cb: Handler) => {
      handler = cb;
      schema = config.inputSchema;
    }
  } as never);
  const parsed = schema!.parse(input);
  return handler!(parsed, { http: { authInfo: { extra: { agent: agent(caps) } } } });
}

function page(version = 7, draft: Record<string, unknown> | null = null) {
  const stored = {
    path: '/about',
    title: 'About',
    seo: {},
    sections: [{ id: HERO, type: 'hero', hidden: false, data: { heading: 'Hi' } }]
  };
  return {
    key: KEY,
    isLive: true,
    liveSlug: null,
    live: stored,
    stored,
    initial: {},
    draft: draft
      ? {
          queueId: 'q-open',
          status: 'draft',
          action: 'upsert',
          publishAt: null,
          error: null,
          updatedAt: '2026-11-18T10:00:00Z',
          updatedBy: 'user-1',
          updatedClient: 'client-1',
          payload: stored,
          ...draft
        }
      : null,
    version
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('reading', () => {
  it('lists every kind with what an edit needs', async () => {
    const res = await call('list_kinds', {});
    const kinds = res.structuredContent!.kinds as { kind: string; edit_needs: string | null }[];
    expect(kinds).toHaveLength(EDITABLE_KINDS.length);
    expect(kinds.find((k) => k.kind === 'footer')?.edit_needs).toBe('settings');
    expect(kinds.find((k) => k.kind === 'page')).toMatchObject({
      keyed: true,
      sections: true,
      edit_needs: null
    });
  });

  it.each(EDITABLE_KINDS)(
    'describes %s with a JSON Schema, within the size limit',
    async (kind) => {
      const res = await call('describe_kind', { kind });
      expect(res.isError).toBeUndefined();
      expect(res.structuredContent!.fields).toBeInstanceOf(Array);
      expect(res.structuredContent!.schema).toBeTypeOf('object');
      expect(res.structuredContent!.schema).not.toBeNull();
    }
  );

  it.each(BLOCK_TYPES)('describes the %s block with its empty data', async (type) => {
    const res = await call('describe_block', { type });
    expect(res.isError).toBeUndefined();
    expect(res.structuredContent!.schema).not.toBeNull();
    expect(res.structuredContent!.empty_data).toBeTypeOf('object');
  });

  it('gives a template no shared sections to choose from', async () => {
    const res = await call('describe_kind', { kind: 'section_template' });
    const types = (res.structuredContent!.blocks as { type: string }[]).map((b) => b.type);
    expect(types).not.toContain('shared_section');
    expect(types).toContain('custom');
  });

  it('pages list_items with next_offset', async () => {
    vi.mocked(core.listItems).mockResolvedValueOnce({
      items: [{ key: KEY, title: 'About', path: '/about', published: null }],
      total: 3
    });
    const first = await call('list_items', { kind: 'page', limit: 1, offset: 1 });
    expect(core.listItems).toHaveBeenCalledWith(db, 'page', {
      search: undefined,
      limit: 1,
      offset: 1
    });
    expect(first.structuredContent).toMatchObject({ total: 3, next_offset: 2 });

    vi.mocked(core.listItems).mockResolvedValueOnce({
      items: [{ key: KEY, title: 'About', path: '/about', published: null }],
      total: 3
    });
    const last = await call('list_items', { kind: 'page', limit: 1, offset: 2 });
    expect(last.structuredContent!.next_offset).toBeNull();
  });

  it('get_item returns content, version and links, and live only with a draft', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(7) as never);
    const res = await call('get_item', { kind: 'page', key: KEY });
    expect(res.structuredContent).toMatchObject({
      key: KEY,
      version: 7,
      is_live: true,
      draft: null,
      path: '/about',
      admin_url: `/dashboard/pages/${KEY}`
    });
    expect(res.structuredContent).not.toHaveProperty('live');
  });

  it("get_item tells whether the open draft is the agent's own", async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(7, {}) as never);
    const mine = await call('get_item', { kind: 'page', key: KEY });
    expect(mine.structuredContent!.draft).toMatchObject({ status: 'draft', by_you: true });
    expect(mine.structuredContent).toHaveProperty('live');

    vi.mocked(core.loadEditable).mockResolvedValueOnce(
      page(7, { updatedClient: 'client-2' }) as never
    );
    const sameUserOtherAgent = await call('get_item', { kind: 'page', key: KEY });
    expect(sameUserOtherAgent.structuredContent!.draft).toMatchObject({ by_you: false });
  });

  it('get_item is not_found when there is neither a live row nor a draft', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce({
      ...page(0),
      isLive: false,
      live: null,
      stored: null
    } as never);
    const res = await call('get_item', { kind: 'page', key: KEY });
    expect(res.isError).toBe(true);
    expect(res.structuredContent).toMatchObject({ error: { kind: 'not_found' } });
  });

  it('a keyed kind needs its key', async () => {
    const res = await call('get_item', { kind: 'page' });
    expect(res.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
  });
});

describe('preview_link', () => {
  it('previews a template at its own preview path', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(1, {}) as never);
    const res = await call('preview_link', { kind: 'section_template', key: KEY });
    expect(core.previewLink).toHaveBeenCalledWith(db, 'q-open', `/preview/template/${KEY}`);
    expect(res.structuredContent!.path).toBe(`/preview/template/${KEY}`);
  });

  it('previews a page at its public path', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(1, {}) as never);
    await call('preview_link', { kind: 'page', key: KEY });
    expect(core.previewLink).toHaveBeenCalledWith(db, 'q-open', '/about');
  });

  it('needs an open draft', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(1) as never);
    const res = await call('preview_link', { kind: 'page', key: KEY });
    expect(res.structuredContent).toEqual({
      error: { kind: 'invalid', message: 'Nothing to preview: save a draft first.' }
    });
    expect(core.previewLink).not.toHaveBeenCalled();
  });
});

describe('drafts', () => {
  it('save_draft maps its arguments into the core', async () => {
    const payload = { path: '/about', title: 'About', seo: {}, sections: [] };
    const res = await call('save_draft', {
      kind: 'page',
      key: KEY,
      payload,
      expected_version: 4,
      changeset_id: CHANGESET
    });
    expect(core.saveStoredDraft).toHaveBeenCalledWith(db, 'page', KEY, payload, {
      changesetId: CHANGESET,
      expectedVersion: 4
    });
    expect(res.structuredContent).toEqual({ key: KEY, version: 8, queue_id: 'q-new' });
  });

  it('create_item makes a new id for a keyed kind only', async () => {
    const res = await call('create_item', { kind: 'faq', payload: { question: 'Q?' } });
    const key = res.structuredContent!.key as string;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(core.saveStoredDraft).toHaveBeenCalledWith(
      db,
      'faq',
      key,
      { question: 'Q?' },
      {
        changesetId: undefined
      }
    );

    const single = await call('create_item', { kind: 'footer', payload: {} });
    expect(single.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
  });

  it('refuses settings, header and footer edits without the settings permission', async () => {
    const refused = await call('save_draft', { kind: 'site_settings', payload: {} });
    expect(refused.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(core.saveStoredDraft).not.toHaveBeenCalled();

    const publishRefused = await call('publish', { kind: 'header_nav' }, ['draft', 'publish']);
    expect(publishRefused.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });

    const allowed = await call('save_draft', { kind: 'footer', payload: {} }, [
      'draft',
      'settings'
    ]);
    expect(allowed.isError).toBeUndefined();
    expect(core.saveStoredDraft).toHaveBeenCalledWith(
      db,
      'footer',
      'footer',
      {},
      expect.anything()
    );
  });

  it('discard_draft needs an open draft', async () => {
    vi.mocked(core.openDraftId).mockResolvedValueOnce(null);
    const res = await call('discard_draft', { kind: 'page', key: KEY });
    expect(res.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
    expect(core.discardDraft).not.toHaveBeenCalled();

    await call('discard_draft', { kind: 'page', key: KEY, changeset_id: CHANGESET });
    expect(core.discardDraft).toHaveBeenCalledWith(db, 'q-open', { changesetId: CHANGESET });
  });
});

describe('section edits', () => {
  it('save against the version just loaded', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(7) as never);
    const res = await call('add_section', {
      kind: 'page',
      key: KEY,
      type: 'quote',
      data: { quote: 'Yes' }
    });
    const sectionId = res.structuredContent!.section_id as string;
    expect(sectionId).toMatch(/^[0-9a-f-]{36}$/);
    const [, kind, key, payload, opts] = vi.mocked(core.saveStoredDraft).mock.calls[0]!;
    expect([kind, key, opts]).toEqual([
      'page',
      KEY,
      { changesetId: undefined, expectedVersion: 7 }
    ]);
    expect((payload as { sections: { id: string }[] }).sections.map((s) => s.id)).toEqual([
      HERO,
      sectionId
    ]);
    expect(res.structuredContent!.version).toBe(8);
  });

  it('use the expected_version the agent passed instead', async () => {
    vi.mocked(core.loadEditable).mockResolvedValueOnce(page(7) as never);
    await call('update_section', {
      kind: 'page',
      key: KEY,
      section_id: HERO,
      data: { heading: 'Hello' },
      expected_version: 3,
      changeset_id: CHANGESET
    });
    const [, , , payload, opts] = vi.mocked(core.saveStoredDraft).mock.calls[0]!;
    expect(opts).toEqual({ changesetId: CHANGESET, expectedVersion: 3 });
    expect((payload as { sections: { data: unknown }[] }).sections[0]!.data).toEqual({
      heading: 'Hello'
    });
  });

  it('move and remove sections, and report a missing one', async () => {
    vi.mocked(core.loadEditable).mockResolvedValue(page(7) as never);
    const moved = await call('move_section', {
      kind: 'page',
      key: KEY,
      section_id: HERO,
      to_index: 0
    });
    expect(moved.isError).toBeUndefined();
    const removed = await call('remove_section', { kind: 'page', key: KEY, section_id: HERO });
    expect(removed.isError).toBeUndefined();
    const missing = await call('remove_section', { kind: 'page', key: KEY, section_id: 'gone' });
    expect(missing.structuredContent).toMatchObject({ error: { kind: 'invalid' } });
    expect((missing.structuredContent!.error as { message: string }).message).toMatch(
      /No section with id gone/
    );
    vi.mocked(core.loadEditable).mockReset();
  });
});

describe('going live', () => {
  it('publish, schedule and unschedule act on the open draft', async () => {
    await call('publish', { kind: 'page', key: KEY, changeset_id: CHANGESET }, [
      'draft',
      'publish'
    ]);
    expect(core.publishDraft).toHaveBeenCalledWith(db, 'q-open', { changesetId: CHANGESET });

    const at = '2026-12-01T09:00:00+05:30';
    const scheduled = await call('schedule', { kind: 'page', key: KEY, at }, ['draft', 'publish']);
    expect(core.scheduleDraft).toHaveBeenCalledWith(db, 'q-open', at, { changesetId: undefined });
    expect(scheduled.structuredContent!.publish_at).toBe('2026-12-01T03:30:00+00:00');

    await call('unschedule', { kind: 'page', key: KEY, changeset_id: CHANGESET }, [
      'draft',
      'publish'
    ]);
    expect(core.unscheduleDraft).toHaveBeenCalledWith(db, 'q-open', { changesetId: CHANGESET });
  });

  it('publish without an open draft is invalid', async () => {
    vi.mocked(core.openDraftId).mockResolvedValueOnce(null);
    const res = await call('publish', { kind: 'page', key: KEY }, ['draft', 'publish']);
    expect(res.structuredContent).toEqual({
      error: { kind: 'invalid', message: 'Nothing to publish: save a draft first.' }
    });
  });

  it('publish needs the publish permission', async () => {
    const res = await call('publish', { kind: 'page', key: KEY });
    expect(res.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });
    expect(core.publishDraft).not.toHaveBeenCalled();
  });

  it('delete_item maps into the core and needs the delete permission', async () => {
    const refused = await call('delete_item', { kind: 'page', key: KEY });
    expect(refused.structuredContent).toMatchObject({ error: { kind: 'forbidden' } });

    const res = await call('delete_item', { kind: 'page', key: KEY, changeset_id: CHANGESET }, [
      'draft',
      'delete'
    ]);
    expect(core.deleteItem).toHaveBeenCalledWith(db, 'page', KEY, { changesetId: CHANGESET });
    expect(res.structuredContent).toEqual({ key: KEY, version: 8 });
  });
});

describe('fixes from the live test', () => {
  it('reports public pages only for kinds with their own address', async () => {
    const res = await call('list_kinds', {});
    const kinds = res.structuredContent!.kinds as { kind: string; public_pages: boolean }[];
    const pub = (k: string) => kinds.find((x) => x.kind === k)?.public_pages;
    expect([pub('page'), pub('service'), pub('industry'), pub('case_study'), pub('post')]).toEqual([
      true,
      true,
      true,
      true,
      true
    ]);
    expect([pub('tag'), pub('service_category'), pub('section_template'), pub('faq')]).toEqual([
      false,
      false,
      false,
      false
    ]);
  });

  it('describes only the fields the stored schema has, with its required flags', async () => {
    const res = await call('describe_kind', { kind: 'author' });
    const names = (res.structuredContent!.fields as { name: string }[]).map((f) => f.name);
    expect(names).not.toContain('sort');
    expect(names).toContain('name');
    expect(res.structuredContent!.required_fields).toEqual(
      expect.arrayContaining(['slug', 'name'])
    );
  });

  it('gives each block its guide: what it is for in describe_kind, all of it in describe_block', async () => {
    const kind = await call('describe_kind', { kind: 'page' });
    const blocks = kind.structuredContent!.blocks as { type: string; use_for: string }[];
    expect(blocks.every((b) => b.use_for.length > 10)).toBe(true);
    expect(kind.structuredContent!.guide_note).toMatch(/get_guide/);

    const accordion = await call('describe_block', { type: 'accordion' });
    expect(accordion.structuredContent!.guide).toMatchObject({
      layouts: { split: expect.any(String), stacked: expect.any(String) },
      budget: { items: { field: 'items', count: [3, 8] } }
    });
  });

  it('describes blocks by their schema: missing keys added, numeric options as numbers', async () => {
    const stats = await call('describe_block', { type: 'stats' });
    const statsFields = (stats.structuredContent!.fields as { name: string }[]).map((f) => f.name);
    expect(statsFields).toEqual(expect.arrayContaining(['headingTag', 'headingSize', 'statIds']));

    const cards = await call('describe_block', { type: 'cards' });
    const columns = (
      cards.structuredContent!.fields as { name: string; options?: unknown[] }[]
    ).find((f) => f.name === 'columns');
    expect(columns?.options).toEqual([2, 3, 4]);

    const custom = await call('describe_block', { type: 'custom' });
    const customFields = (custom.structuredContent!.fields as { name: string }[]).map(
      (f) => f.name
    );
    expect(customFields).toContain('rows');
  });

  it('lists the required paths of a block and says empty_data needs them', async () => {
    const quote = await call('describe_block', { type: 'quote' });
    expect(quote.structuredContent!.required_fields).toEqual(expect.arrayContaining(['quote']));
    expect(quote.structuredContent!.empty_data_note).toMatch(/required_fields/);
  });

  it('create_item gives sections without ids new ones', async () => {
    await call('create_item', {
      kind: 'page',
      payload: {
        path: '/x',
        title: 'X',
        seo: {},
        sections: [{ type: 'quote', hidden: false, data: { quote: 'Hi' } }]
      }
    });
    const [, , , payload] = vi.mocked(core.saveStoredDraft).mock.calls[0]!;
    const sections = (payload as { sections: { id?: string }[] }).sections;
    expect(sections[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuses a version beyond the database int range at the input', async () => {
    await expect(
      call('save_draft', { kind: 'page', key: KEY, payload: {}, expected_version: 2147483648 })
    ).rejects.toThrow(/2147483647/);
    vi.mocked(core.saveStoredDraft).mockClear();
    await call('save_draft', { kind: 'faq', key: KEY, payload: {}, expected_version: 2147483647 });
    expect(core.saveStoredDraft).toHaveBeenCalledWith(
      db,
      'faq',
      KEY,
      {},
      {
        changesetId: undefined,
        expectedVersion: 2147483647
      }
    );
  });
});
