import type { EntryStatusInfo } from '@/lib/status';

/* What a list's screen and its table share: no server code, no editor registry. */

/** The Status filter's choices. */
export const LIST_STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'draft', label: 'Draft · not live' },
  { value: 'changes', label: 'Unpublished changes' },
  { value: 'scheduled', label: 'Scheduled' }
] as const;
export type ListStatus = (typeof LIST_STATUSES)[number]['value'];

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** Columns a list can sort by; a leading "-" sorts the other way. */
export type SortColumn = 'title' | 'detail' | 'updated';

export interface ListParams {
  q: string;
  status: ListStatus;
  /** "title", "-updated"…; null for the kind's own order. */
  sort: string | null;
  page: number;
  per: PageSize;
}

type Raw = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** A list's URL search params, with anything unknown or out of range back at its default. */
export function parseListParams(raw: Raw): ListParams {
  const q = (one(raw.q) ?? '').trim().slice(0, 100);
  const statusRaw = one(raw.status);
  const status = LIST_STATUSES.some((s) => s.value === statusRaw)
    ? (statusRaw as ListStatus)
    : 'all';
  const sortRaw = one(raw.sort) ?? null;
  const sort = sortRaw && /^-?(title|detail|updated)$/.test(sortRaw) ? sortRaw : null;
  const pageRaw = Number(one(raw.page));
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const perRaw = Number(one(raw.per));
  const per = (PAGE_SIZES as readonly number[]).includes(perRaw) ? (perRaw as PageSize) : 25;
  return { q, status, sort, page, per };
}

/** One row of a list, ready to show. */
export interface EntityRow {
  key: string;
  title: string;
  detail: string | null;
  status: EntryStatusInfo;
  updatedAt: string;
  /** The open draft's queue id (Publish now, Discard draft), or null. */
  queueId: string | null;
  isLive: boolean;
  /** The address on the site, when it is live and has a page of its own. */
  publicPath: string | null;
  thumb: string | null;
  url: string;
}

const items = (n: number) => (n === 1 ? 'item' : 'items');

/** One line on what happened to a bulk action, for its toast. */
export function bulkSummary(
  verb: 'Published' | 'Deleted',
  results: readonly { ok: boolean; error?: string }[]
): { ok: boolean; message: string } {
  const done = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  if (failed.length === 0) return { ok: true, message: `${verb} ${done} ${items(done)}.` };
  const reason = failed[0]?.error ? ` ${failed[0].error}` : '';
  return {
    ok: false,
    message: `${verb} ${done} of ${results.length}. ${failed.length} ${items(failed.length)} could not be ${verb.toLowerCase()}.${reason}`
  };
}
