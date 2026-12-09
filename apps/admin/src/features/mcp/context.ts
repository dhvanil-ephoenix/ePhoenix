import 'server-only';
import type { Database } from '@ephoenix/db';
import { getPublicSupabaseEnv } from '@ephoenix/db/env';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { createClient } from '@supabase/supabase-js';
import { CAPABILITIES, type Capability } from '@/features/agents/permissions';
import type { Db } from '@/features/publishing/core';

/*
 * Who is calling the MCP endpoint. AI clients sign in with OAuth 2.1 against Supabase Auth and
 * send the access token as a bearer token: a normal Supabase user token plus a client_id claim
 * (the OAuth client). Every request is checked here, and every database call is then made with
 * that same token, so Postgres applies the admin check and the agent's grant itself
 * (_require_capability in 20261120100000_agents.sql). This file only refuses early.
 */

export interface AgentContext {
  /** A Supabase client that acts with the agent's token. */
  db: Db;
  userId: string;
  email: string | null;
  /** The OAuth client (the AI app) the token was issued to. */
  clientId: string;
  clientName: string;
  capabilities: Capability[];
}

const contextSchema = {
  isCapability: (value: unknown): value is Capability =>
    typeof value === 'string' && (CAPABILITIES as readonly string[]).includes(value)
};

// One client for verifying tokens, reused across requests so the signing keys (JWKS) are cached.
let verifier: Db | null = null;
function tokenVerifier(): Db {
  if (!verifier) {
    const env = getPublicSupabaseEnv();
    verifier = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }
  return verifier;
}

/** A client that sends the agent's token with every request (no session handling). */
export function clientFor(token: string): Db {
  const env = getPublicSupabaseEnv();
  return createClient<Database>(env.url, env.anonKey, { accessToken: async () => token });
}

interface AgentRow {
  is_admin?: unknown;
  client_id?: unknown;
  client_name?: unknown;
  capabilities?: unknown;
  revoked?: unknown;
}

/**
 * withMcpAuth's verifyToken: the AuthInfo for a valid agent token, or undefined (401, and the AI
 * client starts the sign-in again, which shows the consent screen). Refused: no token, a token
 * that does not verify or has expired, a token without a client_id (a plain admin session, not an
 * agent), a user who is not an admin, and an agent whose grant is missing or revoked.
 */
export async function verifyToken(
  _req: Request,
  bearerToken?: string
): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;
  const { data, error } = await tokenVerifier().auth.getClaims(bearerToken);
  if (error || !data) return undefined;
  const claims = data.claims as Record<string, unknown>;
  const clientId = typeof claims.client_id === 'string' ? claims.client_id : '';
  if (!clientId || typeof claims.sub !== 'string' || claims.role !== 'authenticated')
    return undefined;

  const db = clientFor(bearerToken);
  const { data: ctx, error: ctxError } = await db.rpc('agent_context');
  if (ctxError) {
    console.error('[mcp] agent_context failed', ctxError);
    return undefined;
  }
  const agent = (ctx ?? {}) as AgentRow;
  if (agent.is_admin !== true || agent.revoked === true || agent.client_id !== clientId)
    return undefined;
  const capabilities = Array.isArray(agent.capabilities)
    ? agent.capabilities.filter(contextSchema.isCapability)
    : [];

  const context: AgentContext = {
    db,
    userId: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
    clientId,
    clientName: typeof agent.client_name === 'string' ? agent.client_name : 'AI agent',
    capabilities
  };
  return {
    token: bearerToken,
    clientId,
    scopes: capabilities,
    expiresAt: typeof claims.exp === 'number' ? claims.exp : undefined,
    extra: { agent: context }
  };
}

/** The agent behind a tool call (set by verifyToken). */
export function agentFrom(authInfo: AuthInfo | undefined): AgentContext {
  const agent = authInfo?.extra?.agent as AgentContext | undefined;
  if (!agent) throw new Error('MCP tool called without an authenticated agent.');
  return agent;
}
