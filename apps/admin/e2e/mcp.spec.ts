import type { Client } from '@modelcontextprotocol/client';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN } from './helpers';
import {
  callTool,
  connectAgent,
  createThrowawayAdmin,
  deleteAgents,
  deleteContent,
  deleteUser,
  jwtClaims,
  MCP_URL,
  mcpClient,
  okTool,
  revokeAgentInUi,
  supabaseRequest,
  supabaseUrl,
  userAccessToken
} from './mcp-helpers';

/*
 * The MCP endpoint end to end: real OAuth sign-in (mcp-helpers.ts), the real MCP client over
 * Streamable HTTP, and the database's own checks through PostgREST. Every agent, page and FAQ is
 * named with this run's id, and each group removes what it made in afterAll (OAuth clients and
 * grants by id, so groups running in parallel never touch each other's agents).
 */

const RUN = Date.now().toString(36);
const name = (what: string) => `E2E MCP ${what} ${RUN}`;
const pagePath = (what: string) => `/e2e-mcp-${RUN}-${what}`;

function newPage(path: string, title: string) {
  return {
    path,
    title,
    seo: { title: null, description: null, og_image_media_id: null, noindex: false },
    sections: []
  };
}

/** One group's agents and content, removed in afterAll even when a step failed. */
function tracker() {
  const made = { clients: [] as string[], pages: [] as string[], faqs: [] as string[] };
  return {
    made,
    async cleanup() {
      await deleteContent({ pages: made.pages, faqs: made.faqs });
      await deleteAgents(made.clients);
    }
  };
}

type Agent = { client: Client; token: string; clientId: string; name: string };

async function agent(
  page: Page,
  made: { clients: string[] },
  what: string,
  capabilities: ('draft' | 'publish' | 'delete' | 'leads' | 'settings')[],
  user?: { email: string; password: string }
): Promise<Agent> {
  const clientName = name(what);
  const tokens = await connectAgent(page, { clientName, capabilities, user });
  made.clients.push(tokens.clientId);
  const client = await mcpClient(tokens.accessToken, clientName);
  return { client, token: tokens.accessToken, clientId: tokens.clientId, name: clientName };
}

// ── 1. Discovery and the 401 ────────────────────────────────────────────

test.describe('MCP auth', () => {
  test('an unauthenticated request gets a 401 that points at the resource metadata', async ({
    request
  }) => {
    const res = await request.post(MCP_URL, {
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }
    });
    expect(res.status()).toBe(401);
    expect(res.headers()['www-authenticate']).toContain('resource_metadata');
  });

  test('the protected resource metadata names the endpoint and Supabase Auth', async ({
    request
  }) => {
    const res = await request.get('/.well-known/oauth-protected-resource');
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { resource?: string; authorization_servers?: string[] };
    expect(body.resource).toMatch(/\/api\/mcp$/);
    expect(body.authorization_servers).toContain(`${supabaseUrl()}/auth/v1`);
  });
});

// ── 2. A full task in one changeset, then reverted ──────────────────────

test.describe.serial('MCP changeset: create, publish, delete, revert, restore', () => {
  const t = tracker();
  let page: Page;
  let a: Agent;
  let changesetId = '';
  let pageKey = '';
  let faqKey = '';
  let sectionId = '';
  const path = pagePath('task');

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    a = await agent(page, t.made, 'full', ['publish', 'delete']);
  });

  test.afterAll(async () => {
    await a?.client.close();
    await page?.close();
    await t.cleanup();
  });

  test('whoami shows the granted permissions', async () => {
    const me = await okTool(a.client, 'whoami');
    const allowed = (me.permissions as { permission: string; allowed: boolean }[])
      .filter((p) => p.allowed)
      .map((p) => p.permission);
    expect(allowed).toEqual(['draft', 'publish', 'delete']);
  });

  test('begins a changeset, creates and publishes a FAQ', async () => {
    const cs = await okTool(a.client, 'begin_changeset', { title: name('task') });
    changesetId = cs.id as string;
    expect(changesetId).toMatch(/^[0-9a-f-]{36}$/);

    const faq = await okTool(a.client, 'create_item', {
      kind: 'faq',
      payload: {
        question: `${name('faq')}?`,
        answer: 'Made by the MCP end-to-end test.',
        sort: 0,
        published: true
      },
      changeset_id: changesetId
    });
    faqKey = faq.key as string;
    t.made.faqs.push(faqKey);
    await okTool(a.client, 'publish', { kind: 'faq', key: faqKey, changeset_id: changesetId });
  });

  test('creates a page and edits its sections', async () => {
    const created = await okTool(a.client, 'create_item', {
      kind: 'page',
      payload: newPage(path, name('page')),
      changeset_id: changesetId
    });
    pageKey = created.key as string;
    t.made.pages.push(pageKey);
    expect(created.path).toBe(path);

    const block = await okTool(a.client, 'describe_block', { type: 'quote' });
    const added = await okTool(a.client, 'add_section', {
      kind: 'page',
      key: pageKey,
      type: 'quote',
      data: { ...(block.empty_data as object), quote: 'Hello from the MCP end-to-end test.' },
      changeset_id: changesetId
    });
    sectionId = added.section_id as string;
    expect(sectionId).toMatch(/^[0-9a-f-]{36}$/);

    await okTool(a.client, 'update_section', {
      kind: 'page',
      key: pageKey,
      section_id: sectionId,
      data: { attribution: 'The test suite' },
      changeset_id: changesetId
    });
    const item = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    const sections = (item.content as { sections: { id: string; data: Record<string, unknown> }[] })
      .sections;
    expect(sections).toHaveLength(1);
    expect(sections[0]?.data).toMatchObject({
      quote: 'Hello from the MCP end-to-end test.',
      attribution: 'The test suite'
    });
    expect(item.draft).toMatchObject({ by_you: true });
  });

  test('gives a preview link for the draft', async () => {
    const preview = await okTool(a.client, 'preview_link', { kind: 'page', key: pageKey });
    const url = new URL(preview.url as string);
    expect(url.pathname).toBe('/api/preview');
    expect(url.searchParams.get('token')).toBeTruthy();
    expect(url.searchParams.get('path')).toBe(path);
  });

  test('publishes, then saves and publishes an edit', async () => {
    await okTool(a.client, 'publish', { kind: 'page', key: pageKey, changeset_id: changesetId });
    const live = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect(live.is_live).toBe(true);
    expect(live.draft).toBeNull();
    expect(live.version).toBeGreaterThan(0);

    const content = live.content as Record<string, unknown>;
    const saved = await okTool(a.client, 'save_draft', {
      kind: 'page',
      key: pageKey,
      payload: { ...content, title: `${name('page')} edited` },
      expected_version: live.version,
      changeset_id: changesetId
    });
    expect(saved.version).toBeGreaterThan(live.version as number);
    await okTool(a.client, 'publish', { kind: 'page', key: pageKey, changeset_id: changesetId });
    const edited = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect((edited.content as { title: string }).title).toBe(`${name('page')} edited`);
  });

  test('deletes the FAQ it created in the same changeset', async () => {
    await okTool(a.client, 'delete_item', { kind: 'faq', key: faqKey, changeset_id: changesetId });
    const gone = await callTool(a.client, 'get_item', { kind: 'faq', key: faqKey });
    expect(gone.error?.kind).toBe('not_found');
  });

  test('reverting the changeset live removes the page and the FAQ', async () => {
    await okTool(a.client, 'revert_changeset', { id: changesetId, mode: 'publish' });
    const pageGone = await callTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect(pageGone.error?.kind).toBe('not_found');
    const faqGone = await callTool(a.client, 'get_item', { kind: 'faq', key: faqKey });
    expect(faqGone.error?.kind).toBe('not_found');
  });

  test('list_deleted shows both, and restore_version brings the page back live', async () => {
    const pages = await okTool(a.client, 'list_deleted', { kind: 'page', limit: 100 });
    const deletedPage = (pages.deleted as { key: string; version_id: string }[]).find(
      (d) => d.key === pageKey
    );
    expect(deletedPage).toBeTruthy();
    const faqs = await okTool(a.client, 'list_deleted', { kind: 'faq', limit: 100 });
    expect((faqs.deleted as { key: string }[]).some((d) => d.key === faqKey)).toBe(true);

    await okTool(a.client, 'restore_version', { id: deletedPage!.version_id, mode: 'publish' });
    const back = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect(back.is_live).toBe(true);
  });

  test('cleans up: deletes the restored page', async () => {
    await okTool(a.client, 'delete_item', { kind: 'page', key: pageKey });
    const gone = await callTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect(gone.error?.kind).toBe('not_found');
  });
});

// ── 3. Conflicts ────────────────────────────────────────────────────────

test.describe.serial('MCP conflicts', () => {
  const t = tracker();
  let page: Page;
  let a: Agent;
  let pageKey = '';
  const path = pagePath('conflict');

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    a = await agent(page, t.made, 'conflict', ['publish', 'delete']);
    const created = await okTool(a.client, 'create_item', {
      kind: 'page',
      payload: newPage(path, name('conflict page'))
    });
    pageKey = created.key as string;
    t.made.pages.push(pageKey);
    await okTool(a.client, 'publish', { kind: 'page', key: pageKey });
  });

  test.afterAll(async () => {
    await a?.client.close();
    await page?.close();
    await t.cleanup();
  });

  test("an admin's open draft blocks the agent, naming the admin", async () => {
    // The admin's own session (no client_id), as the admin panel saves.
    const adminToken = await userAccessToken(ADMIN);
    const saved = await supabaseRequest('/rest/v1/rpc/save_draft', adminToken, {
      method: 'POST',
      body: {
        p_entity_type: 'page',
        p_entity_key: pageKey,
        p_payload: newPage(path, name('conflict page, admin edit')),
        p_label: 'Page: e2e admin edit'
      }
    });
    expect(saved.status).toBe(200);
    const queueId = saved.body as string;

    const live = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    expect(live.draft).toMatchObject({ by_you: false });
    const refused = await callTool(a.client, 'save_draft', {
      kind: 'page',
      key: pageKey,
      payload: newPage(path, name('conflict page, agent edit'))
    });
    expect(refused.error?.kind).toBe('conflict');
    expect(refused.error?.message).toContain(ADMIN.email);

    const discarded = await supabaseRequest('/rest/v1/rpc/discard_draft', adminToken, {
      method: 'POST',
      body: { p_queue_id: queueId }
    });
    expect(discarded.status).toBe(204);
  });

  test('a stale expected_version is refused instead of overwriting', async () => {
    const item = await okTool(a.client, 'get_item', { kind: 'page', key: pageKey });
    const version = item.version as number;
    expect(version).toBeGreaterThan(1);
    const stale = await callTool(a.client, 'save_draft', {
      kind: 'page',
      key: pageKey,
      payload: newPage(path, name('conflict page, stale')),
      expected_version: version - 1
    });
    expect(stale.error?.kind).toBe('conflict');
    expect(stale.error?.message).toMatch(/changed since you read it/);
  });

  test('cleans up: deletes the page', async () => {
    await okTool(a.client, 'delete_item', { kind: 'page', key: pageKey });
  });
});

// ── 4. Permissions, in the MCP and in the database ──────────────────────

test.describe.serial('MCP permissions', () => {
  const t = tracker();
  let page: Page;
  let a: Agent;
  let draftKey = '';
  let queueId = '';

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    a = await agent(page, t.made, 'drafts only', []);
    const created = await okTool(a.client, 'create_item', {
      kind: 'page',
      payload: newPage(pagePath('drafts'), name('drafts-only page'))
    });
    draftKey = created.key as string;
    queueId = created.queue_id as string;
    t.made.pages.push(draftKey);
  });

  test.afterAll(async () => {
    await a?.client.close();
    await page?.close();
    await t.cleanup();
  });

  test('a drafts-only agent cannot publish, delete or change the header', async () => {
    const publish = await callTool(a.client, 'publish', { kind: 'page', key: draftKey });
    expect(publish.error?.kind).toBe('forbidden');
    const remove = await callTool(a.client, 'delete_item', { kind: 'page', key: draftKey });
    expect(remove.error?.kind).toBe('forbidden');
    const header = await callTool(a.client, 'save_draft', { kind: 'header_nav', payload: {} });
    expect(header.error?.kind).toBe('forbidden');
    expect(header.error?.message).toMatch(/change settings/);
  });

  test('the database refuses apply_publish from the agent token directly', async () => {
    const res = await supabaseRequest('/rest/v1/rpc/apply_publish', a.token, {
      method: 'POST',
      body: { p_queue_id: queueId }
    });
    expect(res.status).toBe(403);
    expect((res.body as { code?: string }).code).toBe('42501');
    const item = await okTool(a.client, 'get_item', { kind: 'page', key: draftKey });
    expect(item.is_live).toBe(false);
  });

  test('the database refuses set_admin_role from an agent token', async () => {
    const res = await supabaseRequest('/rest/v1/rpc/set_admin_role', a.token, {
      method: 'POST',
      body: { p_user_id: jwtClaims(a.token).sub, p_role: 'owner' }
    });
    expect(res.status).toBe(403);
    expect((res.body as { code?: string; message?: string }).code).toBe('42501');
  });

  test('leads are hidden from an agent without the leads permission', async () => {
    const res = await supabaseRequest('/rest/v1/leads?select=id&limit=5', a.token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('discards its draft, then a revoke blocks the very next call', async () => {
    await okTool(a.client, 'discard_draft', { kind: 'page', key: draftKey });
    await revokeAgentInUi(page, a.name);
    await expect(callTool(a.client, 'whoami')).rejects.toThrow();
  });
});

// ── 5. An agent token cannot change its user's password ────────────────

test.describe.serial('MCP account safety', () => {
  const t = tracker();
  // A throwaway admin, so a failure here can never change the seeded owner's password.
  const user = { email: `e2e-mcp-${RUN}@local.test`, password: `e2e-pass-${RUN}-12345` };
  let userId = '';
  let a: Agent;

  test.beforeAll(async ({ browser }) => {
    userId = await createThrowawayAdmin(user);
    const context = await browser.newContext();
    const page = await context.newPage();
    a = await agent(page, t.made, 'account', [], user);
    await context.close();
  });

  test.afterAll(async () => {
    await a?.client.close();
    await t.cleanup();
    if (userId) await deleteUser(userId);
  });

  test('PUT /auth/v1/user with the agent token does not change the password', async () => {
    const res = await supabaseRequest('/auth/v1/user', a.token, {
      method: 'PUT',
      body: { password: 'new-pass-123' }
    });
    expect({ status: res.status, body: res.body }).not.toMatchObject({ status: 200 });
  });
});
