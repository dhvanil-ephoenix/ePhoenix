import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@/features/publishing/core';

vi.mock('server-only', () => ({}));
vi.mock('@/features/publishing/core', async (importOriginal) => ({
  // resolveTarget stays real; the database read is faked.
  ...(await importOriginal<typeof Core>()),
  loadEditable: vi.fn<typeof Core.loadEditable>()
}));

const core = await import('@/features/publishing/core');
const { guideTools } = await import('./guide');

const KEY = '20000000-0000-4000-8000-000000000001';

type Result = {
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: Record<string, unknown>;
};
type Handler = (input: unknown, ctx: unknown) => Promise<Result>;

const db = { rpc: vi.fn<() => Promise<{ error: null }>>(async () => ({ error: null })) };
const agent = {
  db,
  userId: 'user-1',
  email: 'admin@example.com',
  clientId: 'client-1',
  clientName: 'Claude',
  capabilities: ['draft']
};

/** Calls a guide tool the way the MCP server does (input parsed by its schema first). */
async function call(name: string, input: Record<string, unknown>) {
  const tool = guideTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  let handler: Handler | undefined;
  let schema: { parse: (v: unknown) => unknown } | undefined;
  tool.register({
    registerTool: (_n: string, config: { inputSchema: typeof schema }, cb: Handler) => {
      handler = cb;
      schema = config.inputSchema;
    }
  } as never);
  return handler!(schema!.parse(input), { http: { authInfo: { extra: { agent } } } });
}

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

function industry(sections: unknown[], draft = true) {
  const stored = { name: 'Fintech', slug: 'fintech', sections };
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
          updatedAt: '2026-12-03T10:00:00Z',
          updatedBy: 'user-1',
          updatedClient: 'client-1',
          payload: stored
        }
      : null,
    version: 3
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('get_guide', () => {
  it('reads the overview by default, as plain text', async () => {
    const res = await call('get_guide', {});
    expect(res.isError).toBeUndefined();
    expect(res.content[0]?.text).toMatch(/^# How to build a page/);
    expect(res.structuredContent).toMatchObject({ topic: 'overview' });
  });

  it("reads a block's guide and a rule topic", async () => {
    expect((await call('get_guide', { topic: 'accordion' })).content[0]?.text).toContain(
      '### accordion'
    );
    expect((await call('get_guide', { topic: 'balance' })).content[0]?.text).toContain(
      '## Balance'
    );
  });

  it('refuses an unknown topic', async () => {
    await expect(call('get_guide', { topic: 'nonsense' })).rejects.toThrow(/Invalid option/);
  });
});

describe('check_page', () => {
  const hero = {
    id: 'h',
    type: 'hero',
    hidden: false,
    data: { headline: 'A promise', image: 'img' }
  };
  const close = {
    id: 'c',
    type: 'lead_form',
    hidden: false,
    data: { heading: 'Talk', intro: words(15) }
  };

  it('checks the draft and sorts what it finds into fix and consider', async () => {
    vi.mocked(core.loadEditable).mockResolvedValue(
      industry([
        hero,
        {
          id: 'k',
          type: 'cards',
          hidden: false,
          data: {
            heading: 'Our results at Acmeware',
            items: [1, 2, 3].map((i) => ({
              title: 'T',
              text: words(20),
              href: `/case-studies/c${i}`
            }))
          }
        },
        close
      ])
    );
    const res = await call('check_page', {
      kind: 'industry',
      key: KEY,
      source_url: 'https://www.acmeware.com/industries/fintech/'
    });
    expect(res.isError).toBeUndefined();
    const data = res.structuredContent as {
      checked: string;
      fix: { rule: string; section_id: string; position: number }[];
    };
    expect(data.checked).toBe('draft');
    expect(data.fix.map((f) => f.rule)).toEqual(['block-choice', 'source-name']);
    expect(data.fix[0]).toMatchObject({ section_id: 'k', position: 2 });
    expect(res.content[0]?.text).toMatch(/^Checked the draft \(3 sections\): 2 to fix/);
  });

  it('says so when there is nothing to fix', async () => {
    vi.mocked(core.loadEditable).mockResolvedValue(industry([hero, close], false));
    const res = await call('check_page', { kind: 'industry', key: KEY });
    expect(res.content[0]?.text).toMatch(/^Checked the live \(2 sections\): nothing to fix/);
  });

  it('refuses a missing item, and a kind without sections', async () => {
    vi.mocked(core.loadEditable).mockResolvedValue(null);
    expect((await call('check_page', { kind: 'industry', key: KEY })).isError).toBe(true);
    await expect(call('check_page', { kind: 'faq', key: KEY })).rejects.toThrow(/Invalid option/);
  });
});
