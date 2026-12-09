import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@ephoenix/db/env', () => ({
  getPublicSupabaseEnv: () => ({ url: 'https://db.example.com', anonKey: 'publishable' })
}));

const getClaims = vi.fn<(jwt: string) => Promise<unknown>>();
const rpc = vi.fn<(fn: string) => Promise<unknown>>();
const createClient = vi.fn<
  (url: string, key: string, options?: { accessToken?: unknown }) => unknown
>((_url, _key, options) => (options?.accessToken ? { rpc } : { auth: { getClaims } }));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

const { agentFrom, verifyToken } = await import('./context');

const req = new Request('https://admin.example.com/api/mcp', { method: 'POST' });
const claims = (extra: Record<string, unknown> = {}) => ({
  data: {
    claims: {
      sub: 'user-1',
      role: 'authenticated',
      email: 'admin@example.com',
      client_id: 'client-1',
      exp: 2_000_000_000,
      ...extra
    }
  },
  error: null
});
const context = (extra: Record<string, unknown> = {}) => ({
  data: {
    is_admin: true,
    role: 'editor',
    client_id: 'client-1',
    client_name: 'Claude',
    capabilities: ['draft', 'publish', 'nonsense'],
    revoked: false,
    ...extra
  },
  error: null
});

describe('verifyToken', () => {
  beforeEach(() => {
    getClaims.mockReset();
    rpc.mockReset();
  });

  it('refuses a request without a token', async () => {
    expect(await verifyToken(req, undefined)).toBeUndefined();
    expect(getClaims).not.toHaveBeenCalled();
  });

  it('refuses a token that does not verify', async () => {
    getClaims.mockResolvedValue({ data: null, error: new Error('invalid JWT') });
    expect(await verifyToken(req, 'bad')).toBeUndefined();
  });

  it('refuses a plain admin session (no client_id): the MCP is for agents', async () => {
    getClaims.mockResolvedValue(claims({ client_id: undefined }));
    expect(await verifyToken(req, 'session')).toBeUndefined();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuses a token for a role other than authenticated', async () => {
    getClaims.mockResolvedValue(claims({ role: 'anon' }));
    expect(await verifyToken(req, 'anon')).toBeUndefined();
  });

  it.each([
    ['a user who is not an admin', { is_admin: false }],
    ['a revoked agent', { revoked: true, capabilities: [] }],
    ['a grant for another client', { client_id: 'client-2' }]
  ])('refuses %s', async (_label, extra) => {
    getClaims.mockResolvedValue(claims());
    rpc.mockResolvedValue(context(extra));
    expect(await verifyToken(req, 'token')).toBeUndefined();
  });

  it('refuses when the database cannot be asked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getClaims.mockResolvedValue(claims());
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    expect(await verifyToken(req, 'token')).toBeUndefined();
  });

  it('accepts an approved agent, with a client that sends its token', async () => {
    getClaims.mockResolvedValue(claims());
    rpc.mockResolvedValue(context());
    const info = await verifyToken(req, 'token');
    expect(info).toMatchObject({
      token: 'token',
      clientId: 'client-1',
      scopes: ['draft', 'publish'],
      expiresAt: 2_000_000_000
    });
    expect(rpc).toHaveBeenCalledWith('agent_context');
    const agent = agentFrom(info);
    expect(agent).toMatchObject({
      userId: 'user-1',
      email: 'admin@example.com',
      clientName: 'Claude',
      capabilities: ['draft', 'publish']
    });
    const options = createClient.mock.calls.at(-1)?.[2] as { accessToken: () => Promise<string> };
    expect(await options.accessToken()).toBe('token');
  });
});

describe('agentFrom', () => {
  it('fails loudly when a tool runs without an agent', () => {
    expect(() => agentFrom(undefined)).toThrow(/without an authenticated agent/);
  });
});
