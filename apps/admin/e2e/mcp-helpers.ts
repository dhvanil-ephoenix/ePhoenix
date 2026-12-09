import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, type Page } from '@playwright/test';
import { CAPABILITY_INFO, type Capability } from '../src/features/agents/permissions';
import { ADMIN } from './helpers';

/** Where the test client asks Supabase to send the code. The admin answers it with a 404. */
export const E2E_REDIRECT_URI = 'http://localhost:3100/e2e-callback';

/** The admin's MCP endpoint (playwright.config.ts baseURL). */
export const MCP_URL = 'http://localhost:3100/api/mcp';

type EnvName =
  | 'NEXT_PUBLIC_SUPABASE_URL'
  | 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  | 'SUPABASE_SERVICE_ROLE_KEY';

/** A variable from the environment, or from apps/admin/.env.local when the environment lacks it. */
export function env(name: EnvName): string {
  if (!process.env[name]) {
    try {
      process.loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url)));
    } catch {
      // No .env.local: fall through to the clear error below.
    }
  }
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (apps/admin/.env.local).`);
  return value;
}

/** NEXT_PUBLIC_SUPABASE_URL without a trailing slash. */
export function supabaseUrl(): string {
  return env('NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
}

type AuthServerMetadata = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
};

async function jsonOrThrow<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new Error(`${what} failed: HTTP ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

/** The claims of a JWT, unverified (the test only inspects them). */
export function jwtClaims(token: string): Record<string, unknown> {
  const payload = token.split('.')[1];
  if (!payload) throw new Error('The access token is not a JWT.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
}

/**
 * Connects a new AI agent through the real OAuth 2.1 flow: discovery, dynamic client registration,
 * PKCE (S256), sign-in and the admin's consent page, then the code exchange. Ticks `capabilities`
 * on the consent page (drafts are always on). Asserts that the access token carries the registered
 * client id as its client_id claim, which the database's agent grants rely on.
 */
export async function connectAgent(
  page: Page,
  opts: {
    clientName: string;
    capabilities: Capability[];
    /** Who signs in if the login page appears (default: the seeded owner). */
    user?: { email: string; password: string };
  }
): Promise<{ accessToken: string; refreshToken: string; clientId: string }> {
  const user = opts.user ?? ADMIN;
  // 1. Discovery.
  const metadata = await jsonOrThrow<AuthServerMetadata>(
    await fetch(`${supabaseUrl()}/auth/v1/.well-known/oauth-authorization-server`),
    'OAuth discovery'
  );
  for (const key of [
    'authorization_endpoint',
    'token_endpoint',
    'registration_endpoint'
  ] as const) {
    expect(metadata[key], `discovery lists ${key}`).toMatch(/^https?:\/\//);
  }

  // 2. Dynamic client registration (a public client, as AI apps are).
  const registered = await jsonOrThrow<{ client_id: string }>(
    await fetch(metadata.registration_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: opts.clientName,
        redirect_uris: [E2E_REDIRECT_URI],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none'
      })
    }),
    'Client registration'
  );
  const clientId = registered.client_id;
  expect(clientId, 'registration returns a client_id').toBeTruthy();

  // 3. PKCE and state.
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const state = randomBytes(16).toString('base64url');

  // 4. Authorize: Supabase sends the browser to /oauth/consent (via /login when signed out).
  const authorize = new URL(metadata.authorization_endpoint);
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: E2E_REDIRECT_URI,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state
  }).toString();
  await page.goto(authorize.toString());
  await page.waitForURL(/\/(login|oauth\/consent)(\?|$)/);
  if (new URL(page.url()).pathname === '/login') {
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/oauth\/consent\?/);
  }

  const approve = page.getByRole('button', { name: 'Approve', exact: true });
  await expect(approve).toBeVisible();
  await expect(page.getByText(opts.clientName).first()).toBeVisible();
  for (const cap of opts.capabilities) {
    if (cap === 'draft') continue;
    await page.getByRole('checkbox', { name: CAPABILITY_INFO[cap].label, exact: true }).check();
  }

  // 5. Approve and catch the redirect back to the client (the page itself 404s).
  const callback = page.waitForRequest((req) => req.url().startsWith(E2E_REDIRECT_URI));
  await approve.click();
  const returned = new URL((await callback).url());
  expect(returned.searchParams.get('error'), 'the approval is not refused').toBeNull();
  expect(returned.searchParams.get('state'), 'state comes back unchanged').toBe(state);
  const code = returned.searchParams.get('code');
  if (!code) throw new Error(`No code in the redirect: ${returned.toString()}`);

  // 6. Exchange the code.
  const tokens = await jsonOrThrow<{ access_token: string; refresh_token: string }>(
    await fetch(metadata.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: E2E_REDIRECT_URI,
        client_id: clientId,
        code_verifier: codeVerifier
      })
    }),
    'Token exchange'
  );
  expect(tokens.access_token, 'an access token').toBeTruthy();
  expect(tokens.refresh_token, 'a refresh token').toBeTruthy();

  // 7. The grant is keyed by the token's client_id claim; it must be the registered client.
  expect(jwtClaims(tokens.access_token).client_id, 'the token carries the client id').toBe(
    clientId
  );

  return { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, clientId };
}

/** Revokes the active agent named `clientName` from /dashboard/agents, through the UI. */
export async function revokeAgentInUi(page: Page, clientName: string): Promise<void> {
  await page.goto('/dashboard/agents');
  const revokeButton = page.getByRole('button', { name: 'Revoke', exact: true });
  const row = page.getByRole('row').filter({ hasText: clientName }).filter({ has: revokeButton });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Revoke', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(page.getByText(`${clientName} can no longer use the site.`)).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: clientName }).filter({ hasText: 'Revoked' })
  ).not.toHaveCount(0);
}

// ── Talking to the MCP endpoint ─────────────────────────────────────────

/** A connected MCP client that sends the agent's access token with every request. */
export async function mcpClient(accessToken: string, name: string): Promise<Client> {
  const client = new Client({ name, version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    requestInit: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
  await client.connect(transport);
  return client;
}

export type ToolCall = {
  isError: boolean;
  data: Record<string, unknown>;
  /** The error kind and message when isError (invalid, conflict, forbidden, not_found, …). */
  error: { kind: string; message: string } | null;
};

/** Calls a tool and returns its structured result. */
export async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
): Promise<ToolCall> {
  const result = await client.callTool({ name, arguments: args });
  const data = (result.structuredContent ?? {}) as Record<string, unknown>;
  const isError = result.isError === true;
  return {
    isError,
    data,
    error: isError ? ((data.error as ToolCall['error']) ?? { kind: 'unknown', message: '' }) : null
  };
}

/** Calls a tool that must succeed, and returns its data. */
export async function okTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
): Promise<Record<string, unknown>> {
  const res = await callTool(client, name, args);
  if (res.error) throw new Error(`${name} failed: ${res.error.kind}: ${res.error.message}`);
  return res.data;
}

// ── Supabase REST, as a user or as the service role ─────────────────────

export type RestResult = { status: number; body: unknown };

/** A PostgREST or Auth request with the publishable key and the given bearer token. */
export async function supabaseRequest(
  path: string,
  token: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
  apikey = env('NEXT_PUBLIC_SUPABASE_ANON_KEY')
): Promise<RestResult> {
  const res = await fetch(`${supabaseUrl()}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      apikey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'content-type': 'application/json',
      ...init.headers
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body)
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: keep the text.
  }
  return { status: res.status, body };
}

/** The same with the service role (sb_secret_…): bypasses RLS. Test setup and cleanup only. */
export function serviceRequest(
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<RestResult> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return supabaseRequest(path, key, init, key);
}

/** A human admin session's access token (password sign-in; no client_id claim). */
export async function userAccessToken(user: { email: string; password: string }): Promise<string> {
  const res = await supabaseRequest('/auth/v1/token?grant_type=password', '', {
    method: 'POST',
    body: user
  });
  const token = (res.body as { access_token?: string } | null)?.access_token;
  if (res.status !== 200 || !token) {
    throw new Error(`Sign-in for ${user.email} failed: HTTP ${res.status}`);
  }
  return token;
}

/** Creates a confirmed user with an admins row (role editor); returns its id. */
export async function createThrowawayAdmin(user: {
  email: string;
  password: string;
}): Promise<string> {
  const created = await serviceRequest('/auth/v1/admin/users', {
    method: 'POST',
    body: { ...user, email_confirm: true }
  });
  const id = (created.body as { id?: string } | null)?.id;
  if (created.status !== 200 || !id) {
    throw new Error(`Could not create ${user.email}: HTTP ${created.status}`);
  }
  const admin = await serviceRequest('/rest/v1/admins', {
    method: 'POST',
    body: { user_id: id, role: 'editor' },
    headers: { Prefer: 'return=minimal' }
  });
  if (admin.status !== 201)
    throw new Error(`Could not make ${user.email} an admin: HTTP ${admin.status}`);
  return id;
}

/** Deletes a user (its admins row and agent grants go with it). */
export async function deleteUser(id: string): Promise<void> {
  const res = await serviceRequest(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  if (res.status !== 200 && res.status !== 404) {
    throw new Error(`Could not delete user ${id}: HTTP ${res.status}`);
  }
}

/**
 * Removes what connecting agents left behind: their agent_grants rows and their OAuth clients
 * (auth.oauth_clients, through the Auth admin API since the auth schema is not exposed to REST).
 */
export async function deleteAgents(clientIds: readonly string[]): Promise<void> {
  if (clientIds.length === 0) return;
  const grants = await serviceRequest(
    `/rest/v1/agent_grants?client_id=in.(${clientIds.join(',')})`,
    { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
  );
  if (grants.status !== 204)
    throw new Error(`Could not delete agent grants: HTTP ${grants.status}`);
  for (const id of clientIds) {
    const res = await serviceRequest(`/auth/v1/admin/oauth/clients/${id}`, { method: 'DELETE' });
    if (res.status !== 204 && res.status !== 200 && res.status !== 404) {
      throw new Error(`Could not delete OAuth client ${id}: HTTP ${res.status}`);
    }
  }
}

/**
 * Safety net for content a failed test may leave: deletes the rows and open drafts of these
 * pages and FAQs directly (their history stays). A passing run has already deleted them through
 * the MCP tools.
 */
export async function deleteContent(items: { pages: readonly string[]; faqs: readonly string[] }) {
  const keys = [...items.pages, ...items.faqs];
  if (keys.length === 0) return;
  const steps = [
    `/rest/v1/publish_queue?entity_key=in.(${keys.join(',')})&status=in.(draft,scheduled)`,
    ...(items.pages.length ? [`/rest/v1/pages?id=in.(${items.pages.join(',')})`] : []),
    ...(items.faqs.length ? [`/rest/v1/faqs?id=in.(${items.faqs.join(',')})`] : [])
  ];
  for (const path of steps) {
    const res = await serviceRequest(path, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
    if (res.status !== 204) throw new Error(`Cleanup ${path} failed: HTTP ${res.status}`);
  }
}
