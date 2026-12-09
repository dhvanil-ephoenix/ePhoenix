import 'server-only';
import { mediaUrl } from '@ephoenix/db/queries';
import { likePattern } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import type { createClient } from '@/lib/supabase/server';
import {
  liveKeysFor,
  liveRow,
  newDraftRows,
  orderFor,
  type EntityRow,
  type ListDraft,
  type ListParams,
  type ListSource
} from './core';

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

export interface EntityList {
  rows: EntityRow[];
  /** Every row the search and filter match, across pages. */
  total: number;
  page: number;
  per: number;
}

/**
 * One page of a list: searched, filtered by status, sorted and paged in SQL, with the drafts
 * never published (they have no row yet) on top of the first page. Read with the signed-in
 * client, so RLS applies.
 */
export async function loadEntityList(
  supabase: Supabase,
  source: ListSource,
  params: ListParams
): Promise<EntityList> {
  const { data: queue, error: queueError } = await supabase
    .from('publish_queue')
    .select('id, entity_key, status, action, payload, publish_at, updated_at')
    .eq('entity_type', source.kind)
    .in('status', ['draft', 'scheduled'])
    .order('updated_at', { ascending: false })
    .limit(500);
  if (queueError) throw queueError;
  const drafts = (queue ?? []) as ListDraft[];
  const draftOf = new Map(drafts.map((d) => [d.entity_key, d]));

  // Which drafted keys already have a row (changes to a live item) and which are new.
  const existing = new Set<string>();
  if (drafts.length) {
    const { data: found, error } = await supabase
      .from(source.table as 'pages')
      .select('id')
      .in(
        'id',
        drafts.map((d) => d.entity_key)
      );
    if (error) throw error;
    for (const r of (found ?? []) as { id: string }[]) existing.add(r.id);
  }

  const fresh = newDraftRows(source, drafts, existing, params);
  const onlyKeys = liveKeysFor(params.status, drafts, existing);

  let rows: Row[] = [];
  let liveTotal = 0;
  if (!onlyKeys || onlyKeys.length > 0) {
    const from = (params.page - 1) * params.per;
    const { column, ascending } = orderFor(source, params.sort);
    let query = supabase
      .from(source.table as 'pages')
      .select('*', { count: 'exact' })
      .order(column as 'path', { ascending, nullsFirst: false })
      .order('id')
      .range(from, from + params.per - 1);
    if (params.q) {
      const pattern = likePattern(params.q.replace(/[,()"\\]/g, ' '));
      query = source.detailField
        ? query.or(`${source.titleField}.ilike.${pattern},${source.detailField}.ilike.${pattern}`)
        : query.ilike(source.titleField as 'title', pattern);
    }
    if (onlyKeys) query = query.in('id', onlyKeys);
    const { data, error, count } = await query;
    // A page number past the end (an old link) is an empty page, not an error.
    const past = pastEnd(error);
    if (error && !past) throw error;
    rows = past ? [] : ((data ?? []) as unknown as Row[]);
    liveTotal = past ? past.total : (count ?? 0);
  }

  // Thumbnails, in one read.
  const imageIds = source.imageField
    ? [
        ...new Set(
          [...rows, ...fresh.map((r) => payloadOfDraft(draftOf.get(r.key)))]
            .map((r) => r[source.imageField!])
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
        )
      ]
    : [];
  const thumbs = new Map<string, string>();
  if (imageIds.length) {
    const { data: media, error } = await supabase
      .from('media')
      .select('id, path')
      .in('id', imageIds);
    if (error) throw error;
    for (const m of media ?? []) thumbs.set(m.id, mediaUrl(m.path));
  }

  const pageFresh =
    params.status === 'draft'
      ? fresh.slice((params.page - 1) * params.per, params.page * params.per)
      : params.page === 1
        ? fresh
        : [];
  const withThumbs = newDraftRows(
    source,
    drafts.filter((d) => pageFresh.some((r) => r.key === d.entity_key)),
    existing,
    params,
    thumbs
  );

  return {
    rows: [
      ...withThumbs,
      ...rows.map((row) => liveRow(source, row, draftOf.get(String(row.id)), thumbs))
    ],
    total: liveTotal + fresh.length,
    page: params.page,
    per: params.per
  };
}

function payloadOfDraft(draft: ListDraft | undefined): Row {
  return draft?.payload && typeof draft.payload === 'object' ? (draft.payload as Row) : {};
}
