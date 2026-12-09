'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import {
  approveSchema,
  authorizationIdSchema,
  grantIdSchema,
  renameAgentSchema,
  updateCapabilitiesSchema
} from './schema';

const EXPIRED =
  'This connection request is invalid or has expired. Start connecting again from your AI app.';

/** One row of the recent-calls dialog. */
export type AgentCall = {
  id: number;
  tool: string;
  ok: boolean;
  error: string | null;
  ms: number | null;
  created_at: string;
};

/**
 * The consent page's Approve: saves the agent's permissions, then tells Supabase Auth to issue the
 * code. Returns the URL to send the browser to. If Supabase refuses, the grant goes back to how it
 * was, so nothing is left half-done.
 */
export async function approveAgent(input: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    const parsed = approveSchema.safeParse(input);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? EXPIRED);
    const { authorizationId, name, capabilities } = parsed.data;
    const { supabase, user } = await requireAdmin();

    // The client id comes from Supabase, never from the browser; the name is the admin's choice.
    const details = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (details.error || !details.data) throw new ActionError(EXPIRED);
    if ('redirect_url' in details.data) return details.data.redirect_url;
    const { client } = details.data;

    const before = await supabase
      .from('agent_grants')
      .select('id, client_name, capabilities, revoked_at')
      .eq('user_id', user.id)
      .eq('client_id', client.id)
      .maybeSingle();
    if (before.error) throw before.error;

    const granted = await supabase.rpc('grant_agent', {
      p_client_id: client.id,
      p_client_name: name,
      p_capabilities: capabilities
    });
    if (granted.error) throw granted.error;

    const approved = await supabase.auth.oauth.approveAuthorization(authorizationId, {
      skipBrowserRedirect: true
    });
    if (approved.error || !approved.data) {
      const prior = before.data && !before.data.revoked_at ? before.data : null;
      const undo = prior
        ? await supabase.rpc('update_agent_capabilities', {
            p_grant_id: prior.id,
            p_capabilities: prior.capabilities
          })
        : await supabase.rpc('revoke_agent', { p_grant_id: granted.data });
      if (undo.error) console.error('Could not undo the agent grant', undo.error);
      if (prior && prior.client_name !== name) {
        const renamed = await supabase.rpc('rename_agent', {
          p_grant_id: prior.id,
          p_name: prior.client_name
        });
        if (renamed.error) console.error('Could not undo the agent name', renamed.error);
      }
      if (approved.error) console.error('OAuth approval failed', approved.error);
      throw new ActionError(
        'Supabase could not approve this request. Start connecting again from your AI app.'
      );
    }
    revalidatePath('/dashboard/agents');
    return approved.data.redirect_url;
  });
}

/** The consent page's Deny. Returns the URL that tells the AI app it was refused. */
export async function denyAgent(authorizationId: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    const id = authorizationIdSchema.safeParse(authorizationId);
    if (!id.success) throw new ActionError(EXPIRED);
    const { supabase } = await requireAdmin();
    const denied = await supabase.auth.oauth.denyAuthorization(id.data, {
      skipBrowserRedirect: true
    });
    if (denied.error || !denied.data) throw new ActionError(EXPIRED);
    return denied.data.redirect_url;
  });
}

/** Renames an agent so it can be told apart (its own user, or an owner; the database checks). */
export async function renameAgent(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = renameAgentSchema.safeParse(input);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid name.');
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc('rename_agent', {
      p_grant_id: parsed.data.grantId,
      p_name: parsed.data.name
    });
    if (error) throw error;
    revalidatePath('/dashboard/agents');
    return undefined;
  });
}

/** Changes what an agent may do (its own user, or an owner; the database checks). */
export async function updateAgentCapabilities(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = updateCapabilitiesSchema.safeParse(input);
    if (!parsed.success)
      throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid permissions.');
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc('update_agent_capabilities', {
      p_grant_id: parsed.data.grantId,
      p_capabilities: parsed.data.capabilities
    });
    if (error) throw error;
    revalidatePath('/dashboard/agents');
    return undefined;
  });
}

/**
 * Blocks an agent from its next call (the database revoke is the one that counts). For the
 * signed-in user's own agent, the Supabase-side OAuth consent is revoked too, which ends its
 * sessions and means reconnecting asks for approval again.
 */
export async function revokeAgent(grantId: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const id = grantIdSchema.safeParse(grantId);
    if (!id.success) throw new ActionError('Invalid agent.');
    const { supabase, user } = await requireAdmin();
    const { data: grant, error: readError } = await supabase
      .from('agent_grants')
      .select('user_id, client_id')
      .eq('id', id.data)
      .maybeSingle();
    if (readError) throw readError;
    const { error } = await supabase.rpc('revoke_agent', { p_grant_id: id.data });
    if (error) throw error;

    if (grant?.user_id === user.id && z.uuid().safeParse(grant.client_id).success) {
      const oauth = await supabase.auth.oauth.revokeGrant({ clientId: grant.client_id });
      if (oauth.error) console.error('Could not revoke the OAuth consent', oauth.error);
    }
    revalidatePath('/dashboard/agents');
    return undefined;
  });
}

/**
 * Restores the signed-in user's own revoked agent with its last permissions. Needed because
 * Supabase skips the consent page for a client the user already approved there (for example when
 * an owner revoked the agent here).
 */
export async function restoreAgent(grantId: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const id = grantIdSchema.safeParse(grantId);
    if (!id.success) throw new ActionError('Invalid agent.');
    const { supabase, user } = await requireAdmin();
    const { data: grant, error: readError } = await supabase
      .from('agent_grants')
      .select('user_id, client_id, client_name, capabilities')
      .eq('id', id.data)
      .maybeSingle();
    if (readError) throw readError;
    if (!grant) throw new ActionError('That agent does not exist.');
    if (grant.user_id !== user.id) {
      throw new ActionError('Only the user who connected this agent can approve it again.');
    }
    const { error } = await supabase.rpc('grant_agent', {
      p_client_id: grant.client_id,
      p_client_name: grant.client_name,
      p_capabilities: grant.capabilities
    });
    if (error) throw error;
    revalidatePath('/dashboard/agents');
    return undefined;
  });
}

/** The agent's last 20 calls (read under RLS: your own agents, or all for an owner). */
export async function listAgentCalls(grantId: unknown): Promise<ActionResult<AgentCall[]>> {
  return runAction(async () => {
    const id = grantIdSchema.safeParse(grantId);
    if (!id.success) throw new ActionError('Invalid agent.');
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('agent_calls')
      .select('id, tool, ok, error, ms, created_at')
      .eq('grant_id', id.data)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw error;
    return data;
  });
}
