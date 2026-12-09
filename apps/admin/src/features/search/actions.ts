'use server';

import { kindOf } from '@/features/publishing/entities';
import { runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import { likePattern } from '@/lib/page-params';
import {
  PER_KIND,
  rowHit,
  SEARCH_SOURCES,
  searchTerm,
  titleFromLabel,
  hitStatus,
  type QueueRow,
  type SearchGroup,
  type SearchHit
} from './core';

/**
 * Records whose title matches what was typed in the command menu: pages, every catalogue and
 * collection kind, drafts never published, media and leads, five of each. Read with the signed-in
 * client, so RLS decides what comes back.
 */
export async function searchContent(raw: string): Promise<ActionResult<SearchGroup[]>> {
  return runAction(async () => {
    const term = searchTerm(raw);
    if (!term) return [];
    const { supabase } = await requireAdmin();
    const pattern = likePattern(term);

    const [kinds, queued, media, leads] = await Promise.all([
      Promise.all(
        SEARCH_SOURCES.map(async (source) => {
          const columns = source.kind === 'page' ? 'id, title, path' : '*';
          let query = supabase
            .from(source.table as 'pages')
            .select(columns)
            .limit(PER_KIND);
          query =
            source.kind === 'page'
              ? query.or(`title.ilike.${pattern},path.ilike.${pattern}`)
              : query.ilike(source.titleField as 'title', pattern);
          const { data, error } = await query;
          if (error) throw error;
          return { source, rows: (data ?? []) as unknown as Record<string, unknown>[] };
        })
      ),
      supabase
        .from('publish_queue')
        .select('entity_type, entity_key, status, action, publish_at, label')
        .in('status', ['draft', 'scheduled'])
        .ilike('label', pattern)
        .order('updated_at', { ascending: false })
        .limit(20),
      supabase
        .from('media')
        .select('id, alt, path, mime')
        .is('deleted_at', null)
        .or(`alt.ilike.${pattern},path.ilike.${pattern}`)
        .limit(PER_KIND),
      supabase
        .from('leads')
        .select('id, full_name, email, company, status')
        .or(`full_name.ilike.${pattern},email.ilike.${pattern},company.ilike.${pattern}`)
        .order('created_at', { ascending: false })
        .limit(PER_KIND)
    ]);
    if (queued.error) throw queued.error;
    if (media.error) throw media.error;
    if (leads.error) throw leads.error;

    // The open drafts of what was found, for its status.
    const liveIds = kinds.flatMap(({ rows }) => rows.map((row) => String(row.id)));
    const { data: openDrafts, error: draftError } = liveIds.length
      ? await supabase
          .from('publish_queue')
          .select('entity_type, entity_key, status, action, publish_at, label')
          .in('status', ['draft', 'scheduled'])
          .in('entity_key', liveIds)
      : { data: [], error: null };
    if (draftError) throw draftError;
    const draftOf = new Map(
      ((openDrafts ?? []) as QueueRow[]).map((d) => [`${d.entity_type}:${d.entity_key}`, d])
    );

    const groups: SearchGroup[] = kinds.map(({ source, rows }) => {
      const hits = rows.map((row) =>
        rowHit(source, row, draftOf.get(`${source.kind}:${String(row.id)}`))
      );
      const found = new Set(hits.map((hit) => hit.id));
      // Drafts never published have no row yet: the queue's label holds their title.
      for (const draft of (queued.data ?? []) as QueueRow[]) {
        if (hits.length >= PER_KIND) break;
        if (draft.action !== 'upsert' || found.has(draft.entity_key)) continue;
        if (kindOf(draft.entity_type, draft.entity_key) !== source.kind) continue;
        found.add(draft.entity_key);
        hits.push({
          id: draft.entity_key,
          title: titleFromLabel(draft.label),
          detail: null,
          url: rowHit(source, { id: draft.entity_key }, undefined).url,
          status: hitStatus(false, draft)
        });
      }
      return { label: source.label, icon: source.icon, hits };
    });

    groups.push({
      label: 'Media',
      icon: 'media',
      hits: (media.data ?? []).map((item): SearchHit => ({
        id: item.id,
        title: item.alt.trim() || item.path.split('/').pop() || 'File',
        detail: item.mime,
        url: `/dashboard/media?q=${encodeURIComponent(item.alt.trim() || term)}`,
        status: null
      }))
    });
    groups.push({
      label: 'Leads',
      icon: 'inbox',
      hits: (leads.data ?? []).map((lead): SearchHit => ({
        id: lead.id,
        title: lead.full_name,
        detail: [lead.company, lead.email].filter(Boolean).join(' · ') || null,
        url: `/dashboard/leads/${lead.id}`,
        status: null
      }))
    });

    return groups.filter((group) => group.hits.length > 0);
  });
}
