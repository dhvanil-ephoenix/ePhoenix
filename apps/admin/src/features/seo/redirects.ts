import 'server-only';
import { redirectDraftSchema } from '@ephoenix/db';
import { z } from 'zod';
import type { Db } from '@/features/publishing/core';
import { ActionError } from '@/lib/action-result';
import { pastEnd } from '@/lib/page-range';

/*
 * Redirects without a session: the SEO screen's actions (after requireAdmin) and the MCP site
 * tools (with the agent's token) share these. A redirect goes through the publishing queue, so it
 * is versioned like everything else, and is published at once.
 */

export const sourceSchema = z
  .string()
  .trim()
  .max(200)
  .regex(/^\/(?!\/)[a-z0-9\-/]+$/, 'The old address is a site path such as /old-page');

export const redirectSchema = z.object({ source_path: sourceSchema }).and(redirectDraftSchema);

export interface RedirectRow {
  source_path: string;
  target_path: string;
  status: number;
  created_at: string;
}

interface Options {
  changesetId?: string | null;
}

const changeset = (opts?: Options) =>
  opts?.changesetId ? { p_changeset_id: opts.changesetId } : {};

async function queueAndPublish(
  db: Db,
  args: {
    key: string;
    payload: Record<string, unknown>;
    action: 'upsert' | 'delete';
    label: string;
  },
  opts?: Options
): Promise<void> {
  const { data: id, error } = await db.rpc('save_draft', {
    p_entity_type: 'redirect',
    p_entity_key: args.key,
    p_payload: args.payload as never,
    p_action: args.action,
    p_label: args.label,
    ...changeset(opts)
  });
  if (error) throw error;
  const published = await db.rpc('apply_publish', { p_queue_id: id, ...changeset(opts) });
  if (published.error) throw published.error;
}

/** Adds or changes a redirect and publishes it. */
export async function saveRedirectWith(db: Db, input: unknown, opts?: Options): Promise<void> {
  const parsed = redirectSchema.safeParse(input);
  if (!parsed.success)
    throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid redirect.');
  const { source_path, target_path, status } = parsed.data;
  if (source_path === target_path) {
    throw new ActionError('A redirect must lead to a different address.');
  }
  await queueAndPublish(
    db,
    {
      key: source_path,
      payload: { target_path, status },
      action: 'upsert',
      label: `Redirect: ${source_path} → ${target_path}`
    },
    opts
  );
}

/** Removes a redirect (through the queue, so it is in the history). */
export async function deleteRedirectWith(db: Db, source: unknown, opts?: Options): Promise<void> {
  const parsed = sourceSchema.safeParse(source);
  if (!parsed.success) throw new ActionError('Invalid redirect.');
  await queueAndPublish(
    db,
    { key: parsed.data, payload: {}, action: 'delete', label: `Delete redirect: ${parsed.data}` },
    opts
  );
}

/** Redirects by old address; `search` matches either address. */
export async function listRedirectsWith(
  db: Db,
  input: { search?: string; limit: number; offset: number }
): Promise<{ redirects: RedirectRow[]; total: number }> {
  // Paths only hold these characters, so the filter needs no escaping.
  const search = (input.search ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\-/]/g, '')
    .slice(0, 100);
  let query = db
    .from('redirects')
    .select('source_path, target_path, status, created_at', { count: 'exact' })
    .order('source_path')
    .range(input.offset, input.offset + input.limit - 1);
  if (search) query = query.or(`source_path.ilike.*${search}*,target_path.ilike.*${search}*`);
  const { data, error, count } = await query;
  const past = pastEnd(error);
  if (error && !past) throw error;
  return { redirects: past ? [] : (data ?? []), total: past ? past.total : (count ?? 0) };
}
