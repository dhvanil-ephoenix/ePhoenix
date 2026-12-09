import 'server-only';
import { catalog, collections, isCatalogType, type CollectionType } from '@ephoenix/content';
import { fromRow } from '@ephoenix/content/fields';
import type { Database } from '@ephoenix/db';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ActionError } from '@/lib/action-result';
import { pastEnd } from '@/lib/page-range';
import {
  buildPayload,
  EDITABLE,
  EDITABLE_KINDS,
  entityKeyFor,
  kindOf,
  labelFor,
  publicPathOf,
  type EditableKind
} from './entities';

/*
 * The publishing engine without a session: every function takes the Supabase client to act with.
 * The admin's server actions pass the signed-in admin's client (after requireAdmin()); the MCP
 * endpoint passes a client carrying the agent's OAuth token. The database decides what each may
 * do (is_admin, the agent's grant), so nothing here re-checks permissions.
 */

export type Db = SupabaseClient<Database>;
type Row = Record<string, unknown>;

/** What a write belongs to and what it expects. */
export interface WriteOptions {
  /** The caller's open changeset, if the change is part of a task. */
  changesetId?: string | null;
  /** Refuse the save when the item's latest version is not this one. */
  expectedVersion?: number | null;
}

export interface DraftInfo {
  queueId: string;
  status: 'draft' | 'scheduled';
  action: 'upsert' | 'delete';
  publishAt: string | null;
  error: string | null;
  updatedAt: string;
  /** Who last saved it: the admin, and the agent when an agent did. */
  updatedBy: string | null;
  updatedClient: string | null;
}

export interface Editable {
  key: string;
  isLive: boolean;
  /** The published slug, when the entity has one (for the slug-change notice). */
  liveSlug: string | null;
  /** The live content, in payload shape (null when not live). */
  live: Row | null;
  /** The open draft's payload or the live value, as stored (payload shape). */
  stored: Row | null;
  /** The same as form values for the entity's fields. */
  initial: Row;
  draft: (DraftInfo & { payload: Row }) | null;
  /** The latest version number (0 when the item has no history yet). */
  version: number;
}

const kindSchema = z.enum(EDITABLE_KINDS as [EditableKind, ...EditableKind[]]);
const idSchema = z.uuid();
const pathSchema = z
  .string()
  .regex(/^\/(?!\/)[a-z0-9\-/]*$/)
  .max(200);

/** A kind and an entity key, checked: the singleton key, or a row uuid. */
export function resolveTarget(kind: unknown, key: unknown) {
  const parsedKind = kindSchema.safeParse(kind);
  if (!parsedKind.success) throw new ActionError(`Unknown kind "${String(kind)}".`);
  const entityKey = entityKeyFor(parsedKind.data, typeof key === 'string' ? key : null);
  if (!entityKey) throw new ActionError('This item has no valid id (a uuid).');
  return { kind: parsedKind.data, entityKey, def: EDITABLE[parsedKind.data] };
}

export function queueId(value: unknown): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ActionError('That change no longer exists.');
  return parsed.data;
}

function rpcOptions(opts: WriteOptions | undefined) {
  return {
    p_changeset_id: opts?.changesetId ?? undefined,
    p_expected_seq: opts?.expectedVersion ?? undefined
  };
}

/** Checks a stored-shape payload against the kind's schema; the first problem as a message. */
export function parseStored(
  kind: EditableKind,
  payload: unknown
): { ok: true; payload: Row } | { ok: false; error: string } {
  const parsed = EDITABLE[kind].schema.safeParse(payload);
  if (parsed.success) return { ok: true, payload: parsed.data as Row };
  const issue = parsed.error.issues[0];
  const at = issue?.path.length ? `${issue.path.join('.')}: ` : '';
  return { ok: false, error: `${at}${issue?.message ?? 'The content is not valid.'}` };
}

/** Saves a stored-shape payload as the item's open draft; returns the queue id. */
export async function saveStoredDraft(
  db: Db,
  kind: EditableKind,
  key: string | null | undefined,
  payload: unknown,
  opts?: WriteOptions
): Promise<string> {
  const t = resolveTarget(kind, key);
  const checked = parseStored(t.kind, payload);
  if (!checked.ok) throw new ActionError(checked.error);
  const { data, error } = await db.rpc('save_draft', {
    p_entity_type: t.def.entityType,
    p_entity_key: t.entityKey,
    p_payload: checked.payload as never,
    p_action: 'upsert',
    p_label: labelFor(t.kind, checked.payload),
    ...rpcOptions(opts)
  });
  if (error) throw error;
  return data;
}

/** Saves form values (the admin's editors) as the item's open draft; returns the queue id. */
export async function saveFormDraft(
  db: Db,
  kind: unknown,
  value: unknown,
  key?: unknown,
  opts?: WriteOptions
): Promise<string> {
  const t = resolveTarget(kind, key);
  const built = buildPayload(t.kind, value);
  if (!built.ok) throw new ActionError(built.error);
  const { data, error } = await db.rpc('save_draft', {
    p_entity_type: t.def.entityType,
    p_entity_key: t.entityKey,
    p_payload: built.payload as never,
    p_action: 'upsert',
    p_label: labelFor(t.kind, built.payload),
    ...rpcOptions(opts)
  });
  if (error) throw error;
  return data;
}

export async function publishDraft(db: Db, id: unknown, opts?: WriteOptions): Promise<void> {
  const { error } = await db.rpc('apply_publish', {
    p_queue_id: queueId(id),
    p_changeset_id: opts?.changesetId ?? undefined
  });
  if (error) throw error;
}

/** Schedules an open draft; returns the minute it goes live (rounded up). */
export async function scheduleDraft(
  db: Db,
  id: unknown,
  at: unknown,
  opts?: WriteOptions
): Promise<string> {
  const when = z.iso.datetime({ offset: true }).safeParse(at);
  if (!when.success)
    throw new ActionError('Pick a valid date and time (ISO 8601 with a time zone).');
  const { data, error } = await db.rpc('schedule_publish', {
    p_queue_id: queueId(id),
    p_at: when.data,
    p_changeset_id: opts?.changesetId ?? undefined
  });
  if (error) throw error;
  return data;
}

export async function unscheduleDraft(db: Db, id: unknown, opts?: WriteOptions): Promise<void> {
  const { error } = await db.rpc('unschedule_publish', {
    p_queue_id: queueId(id),
    p_changeset_id: opts?.changesetId ?? undefined
  });
  if (error) throw error;
}

export async function discardDraft(db: Db, id: unknown, opts?: WriteOptions): Promise<void> {
  const { error } = await db.rpc('discard_draft', {
    p_queue_id: queueId(id),
    p_changeset_id: opts?.changesetId ?? undefined
  });
  if (error) throw error;
}

/** Deletes a keyed item (page, catalogue or collection row) now; a copy stays in its history. */
export async function deleteItem(
  db: Db,
  kind: unknown,
  key: unknown,
  opts?: WriteOptions
): Promise<void> {
  const t = resolveTarget(kind, key);
  if (t.def.entityKey !== null) throw new ActionError(`${t.def.label} cannot be deleted.`);
  // Name the item ("Delete: FAQ: Do you sign NDAs?"), so the history says which one went.
  const live = await liveValue(db, t.kind, t.entityKey);
  if (!live) {
    const draft = await openDraftId(db, t.kind, t.entityKey);
    // P0404 reads as "not found" in the admin and in the MCP tools alike.
    throw {
      code: 'P0404',
      message: draft
        ? `This ${t.def.singular ?? 'item'} was never published; discard its draft instead.`
        : `No ${t.def.singular ?? 'item'} with that id.`
    };
  }
  const { data: id, error } = await db.rpc('save_draft', {
    p_entity_type: t.def.entityType,
    p_entity_key: t.entityKey,
    p_payload: {},
    p_action: 'delete',
    p_label: `Delete: ${labelFor(t.kind, live)}`,
    ...rpcOptions(opts)
  });
  if (error) throw error;
  await publishDraft(db, id, opts);
}

/** A 30-minute link that shows an open draft on the public site at `path`. */
export async function previewLink(db: Db, id: unknown, path = '/'): Promise<string> {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site)
    throw new ActionError('NEXT_PUBLIC_SITE_URL is not set, so there is no site to preview.');
  const { data: token, error } = await db.rpc('create_preview_token', { p_queue_id: queueId(id) });
  if (error) throw error;
  // The site exchanges the token once for an httpOnly cookie and drops it from the URL.
  const url = new URL('/api/preview', site);
  url.searchParams.set('token', token);
  url.searchParams.set('path', pathSchema.safeParse(path).success ? path : '/');
  return url.toString();
}

/**
 * Where a draft shows on the site: its item's public path (from the draft itself, so a changed
 * slug previews at its new address), a section template's preview route, or else the home page.
 */
export async function draftPreviewPath(db: Db, id: unknown): Promise<string> {
  const { data, error } = await db
    .from('publish_queue')
    .select('entity_type, entity_key, payload')
    .eq('id', queueId(id))
    .maybeSingle();
  if (error) throw error;
  const kind = data ? kindOf(data.entity_type, data.entity_key) : null;
  if (!data || !kind) return '/';
  if (kind === 'section_template') return `/preview/template/${data.entity_key}`;
  return publicPathOf(kind, data.payload) ?? '/';
}

/** The live value of an editable entity, in its payload shape (or null). */
async function liveValue(db: Db, kind: EditableKind, key: string): Promise<Row | null> {
  const def = EDITABLE[kind];
  if (def.entityType === 'site_settings') {
    const { data, error } = await db
      .from('site_settings')
      .select(
        'name, tagline, description, contact, socials, seo, theme, analytics, lead_recipient, logo_media_id, og_image_media_id'
      )
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    return data as Row | null;
  }
  if (def.entityType === 'global') {
    const { data, error } = await db.from('globals').select('data').eq('key', key).maybeSingle();
    if (error) throw error;
    return (data?.data as Row | undefined) ?? null;
  }
  if (def.entityType === 'page') {
    const { data, error } = await db
      .from('pages')
      .select('path, title, seo, sections')
      .eq('id', key)
      .maybeSingle();
    if (error) throw error;
    return data as Row | null;
  }
  const table = isCatalogType(kind)
    ? catalog[kind].table
    : collections[kind as CollectionType].table;
  const { data, error } = await db.from(table).select('*').eq('id', key).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

/** The item's latest version number (0 when it has no history). */
export async function latestVersion(db: Db, kind: EditableKind, key: string): Promise<number> {
  const { data, error } = await db
    .from('revisions')
    .select('seq')
    .eq('entity_type', EDITABLE[kind].entityType)
    .eq('entity_key', key)
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.seq ?? 0;
}

/**
 * What an edit screen (or an agent) works from: the open draft if there is one, otherwise the
 * live value, plus the draft's status and owner and the latest version number. `key` is the row
 * id for keyed kinds (pages, collections).
 */
export async function loadEditable(
  db: Db,
  kind: EditableKind,
  key?: string | null
): Promise<Editable | null> {
  const entityKey = entityKeyFor(kind, key);
  if (!entityKey) return null;
  const def = EDITABLE[kind];
  const [live, { data: draft, error }, version] = await Promise.all([
    liveValue(db, kind, entityKey),
    db
      .from('publish_queue')
      .select(
        'id, status, publish_at, error, payload, updated_at, action, updated_by, updated_client'
      )
      .eq('entity_type', def.entityType)
      .eq('entity_key', entityKey)
      .in('status', ['draft', 'scheduled'])
      .maybeSingle(),
    latestVersion(db, kind, entityKey)
  ]);
  if (error) throw error;

  const pendingDelete = draft?.action === 'delete';
  const stored = (pendingDelete ? live : ((draft?.payload as Row | undefined) ?? live)) ?? null;
  return {
    key: entityKey,
    isLive: live !== null,
    liveSlug: typeof live?.slug === 'string' ? live.slug : null,
    live,
    stored,
    initial: fromRow(def.fields, stored),
    draft: draft
      ? {
          queueId: draft.id,
          status: draft.status as DraftInfo['status'],
          action: draft.action as DraftInfo['action'],
          publishAt: draft.publish_at,
          error: draft.error,
          updatedAt: draft.updated_at,
          updatedBy: draft.updated_by,
          updatedClient: draft.updated_client,
          payload: draft.payload as Row
        }
      : null,
    version
  };
}

/** The open draft's queue id of an item, or null. */
export async function openDraftId(db: Db, kind: EditableKind, key: string): Promise<string | null> {
  const { data, error } = await db
    .from('publish_queue')
    .select('id')
    .eq('entity_type', EDITABLE[kind].entityType)
    .eq('entity_key', key)
    .in('status', ['draft', 'scheduled'])
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export interface ItemSummary {
  key: string;
  title: string;
  /** Public path, when the kind has pages on the site. */
  path: string | null;
  published: boolean | null;
}

/**
 * Live items of a keyed kind, by title, `limit` at a time from `offset`. Singletons (settings,
 * header, footer) are not listed; read them with loadEditable.
 */
export async function listItems(
  db: Db,
  kind: EditableKind,
  { search, limit = 50, offset = 0 }: { search?: string; limit?: number; offset?: number }
): Promise<{ items: ItemSummary[]; total: number }> {
  const def = EDITABLE[kind];
  if (def.entityKey !== null)
    throw new ActionError(`${def.label} is a single item; read it directly.`);
  const titleField = def.titleField ?? 'id';
  const table =
    kind === 'page'
      ? 'pages'
      : isCatalogType(kind)
        ? catalog[kind].table
        : collections[kind as CollectionType].table;
  const size = Math.min(Math.max(Math.trunc(limit), 1), 200);
  const from = Math.max(Math.trunc(offset), 0);
  let query = db
    .from(table as 'pages')
    .select('*', { count: 'exact' })
    .order(titleField as 'title')
    .order('id')
    .range(from, from + size - 1);
  // % and _ are matched literally; commas and brackets would break PostgREST's filter syntax.
  const term = search
    ?.trim()
    .replace(/[,()]/g, ' ')
    .replace(/[\\%_]/g, (c) => `\\${c}`);
  if (term) query = query.ilike(titleField as 'title', `%${term}%`);
  const { data, error, count } = await query;
  const past = pastEnd(error);
  if (error && !past) throw error;
  const items = ((past ? [] : (data ?? [])) as unknown as Row[]).map((row) => ({
    key: String(row.id),
    title: String(row[titleField] ?? ''),
    path: def.pathOf ? def.pathOf(row) : null,
    // A page row is live by definition (drafts live in the publishing queue).
    published: typeof row.published === 'boolean' ? row.published : kind === 'page' ? true : null
  }));
  return { items, total: past ? past.total : (count ?? items.length) };
}
