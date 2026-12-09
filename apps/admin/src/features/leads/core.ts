import 'server-only';
import { z } from 'zod';
import type { Db } from '@/features/publishing/core';
import { ActionError } from '@/lib/action-result';
import { pastEnd } from '@/lib/page-range';
import { LEAD_STATUSES, leadSearchFilter, parseLeadFilters, type LeadStatus } from './filters';

/*
 * The leads inbox without a session: the admin's actions (after requireAdmin) and the MCP leads
 * tools (with the agent's token, which needs the "leads" permission) share these. Row-level
 * security and update_lead decide who may read and change leads.
 */

export interface LeadSummary {
  id: string;
  full_name: string;
  email: string;
  company: string | null;
  status: string;
  source_path: string | null;
  created_at: string;
}

export interface Lead extends LeadSummary {
  phone: string | null;
  details: string;
  notes: string | null;
  agree_marketing: boolean;
  utm: unknown;
  updated_at: string;
}

export const updateLeadSchema = z.object({
  id: z.uuid(),
  status: z.enum(LEAD_STATUSES),
  notes: z.string().max(5000, 'Notes are at most 5000 characters')
});

/** One page of leads, newest first; `search` matches name, email or company. */
export async function listLeadsWith(
  db: Db,
  input: { status?: LeadStatus | null; search?: string; limit: number; offset: number }
): Promise<{ leads: LeadSummary[]; total: number }> {
  // The same safe-character search as the inbox screen.
  const { q } = parseLeadFilters({ q: input.search ?? '' });
  let query = db
    .from('leads')
    .select('id, full_name, email, company, status, source_path, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id')
    .range(input.offset, input.offset + input.limit - 1);
  if (input.status) query = query.eq('status', input.status);
  const search = leadSearchFilter(q);
  if (search) query = query.or(search);
  const { data, error, count } = await query;
  // An offset past the last row is an empty page, not an error.
  const past = pastEnd(error);
  if (error && !past) throw error;
  return { leads: past ? [] : (data ?? []), total: past ? past.total : (count ?? 0) };
}

/** One lead with everything the visitor sent (ip_hash is left out). */
export async function getLeadWith(db: Db, id: unknown): Promise<Lead> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) throw new ActionError('That lead does not exist.');
  const { data, error } = await db
    .from('leads')
    .select(
      'id, full_name, email, company, status, source_path, created_at, phone, details, notes, agree_marketing, utm, updated_at'
    )
    .eq('id', parsed.data)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('That lead does not exist.'), { code: 'P0404' });
  return data;
}

/** Status and notes of one lead (update_lead checks the role again). */
export async function updateLeadWith(db: Db, input: unknown): Promise<void> {
  const parsed = updateLeadSchema.safeParse(input);
  if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid lead.');
  const { error } = await db.rpc('update_lead', {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes
  });
  if (error) throw error;
}
