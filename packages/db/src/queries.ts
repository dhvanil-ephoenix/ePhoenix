import {
  globalSchemas,
  pageSeoSchema,
  sectionSchema,
  type GlobalKey,
  type GlobalValue,
  type PageSeo,
  type Section
} from '@ephoenix/content';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getPublicSupabaseEnv } from './env';
import type {
  ClientRow,
  FaqRow,
  Media,
  PreviewDraft,
  Redirect,
  SiteSettings,
  StatRow,
  TeamMemberRow,
  TestimonialRow
} from './index';

type Client = SupabaseClient<Database>;

/** The public Storage bucket that holds media files. */
export const MEDIA_BUCKET = 'media';

/**
 * The site_settings singleton (id = 1).
 *
 * @throws Error when the query fails or the row is missing.
 */
export async function getSiteSettings(client: Client): Promise<SiteSettings> {
  const { data, error } = await client.from('site_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(`Could not load site settings: ${error.message}`);
  if (!data)
    throw new Error('Site settings are missing: the site_settings row (id = 1) does not exist.');
  return data;
}

/**
 * A global block, parsed with its schema from @ephoenix/content, or null
 * when it has not been published yet.
 *
 * @throws Error when the query fails or the stored value doesn't match the schema.
 */
export async function getGlobal<K extends GlobalKey>(
  client: Client,
  key: K
): Promise<GlobalValue<K> | null> {
  const { data, error } = await client.from('globals').select('data').eq('key', key).maybeSingle();
  if (error) throw new Error(`Could not load global "${key}": ${error.message}`);
  if (!data) return null;
  const parsed = globalSchemas[key].safeParse(data.data);
  if (!parsed.success) {
    throw new Error(
      `Global "${key}" is invalid: ${parsed.error.issues[0]?.message ?? 'bad shape'}`
    );
  }
  return parsed.data as GlobalValue<K>;
}

/** Every redirect, ordered by source path. */
export async function getRedirects(client: Client): Promise<Redirect[]> {
  const { data, error } = await client
    .from('redirects')
    .select('source_path, target_path, status')
    .order('source_path')
    .limit(10000);
  if (error) throw new Error(`Could not load redirects: ${error.message}`);
  return data;
}

/** One media item, or null when it doesn't exist. */
export async function getMedia(client: Client, id: string): Promise<Media | null> {
  const { data, error } = await client.from('media').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`Could not load media ${id}: ${error.message}`);
  return data;
}

/** Public URL of a file in the media bucket. */
export function mediaUrl(path: string): string {
  const { url } = getPublicSupabaseEnv();
  const encoded = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${url.replace(/\/+$/, '')}/storage/v1/object/public/${MEDIA_BUCKET}/${encoded}`;
}

/**
 * The draft a preview token was created for (at most one item). An unknown
 * or expired token returns an empty list.
 *
 * @throws Error when the RPC fails.
 */
export async function getPreviewDrafts(client: Client, token: string): Promise<PreviewDraft[]> {
  const { data, error } = await client.rpc('preview_drafts', { p_token: token });
  if (error) throw new Error(`Could not load preview drafts: ${error.message}`);
  return (data ?? []).map(({ entity_type, entity_key, payload }) => ({
    entity_type,
    entity_key,
    payload
  }));
}

// ── Pages ────────────────────────────────────────────────────────────────

export interface Page {
  id: string;
  path: string;
  title: string;
  seo: PageSeo;
  sections: Section[];
  updated_at: string;
}

/**
 * Parses a stored page row. A section that no longer matches its block
 * schema is dropped (and logged) instead of failing the whole page; invalid
 * SEO settings fall back to the defaults.
 */
/**
 * Valid sections in order. An invalid or duplicate section is skipped (and logged) so one bad
 * block can never take a whole page down.
 */
export function parseSections(label: string, value: unknown): Section[] {
  const raw = Array.isArray(value) ? value : [];
  const sections: Section[] = [];
  const seen = new Set<string>();
  for (const [i, item] of raw.entries()) {
    const parsed = sectionSchema.safeParse(item);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      console.error(
        `${label}: section ${i + 1} skipped (${issue?.path.join('.')}: ${issue?.message})`
      );
      continue;
    }
    if (seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    sections.push(parsed.data);
  }
  return sections;
}

export function parsePage(row: {
  id: string;
  path: string;
  title: string;
  seo: unknown;
  sections: unknown;
  updated_at: string;
}): Page {
  const seo = pageSeoSchema.safeParse(row.seo);
  if (!seo.success)
    console.error(`Page ${row.path}: invalid SEO settings, using defaults`, seo.error.issues[0]);
  const sections = parseSections(`Page ${row.path}`, row.sections);
  return {
    id: row.id,
    path: row.path,
    title: row.title,
    seo: seo.success ? seo.data : pageSeoSchema.parse({}),
    sections,
    updated_at: row.updated_at
  };
}

/** The live page at a path, parsed, or null. */
export async function getPageByPath(client: Client, path: string): Promise<Page | null> {
  const { data, error } = await client
    .from('pages')
    .select('id, path, title, seo, sections, updated_at')
    .eq('path', path)
    .maybeSingle();
  if (error) throw new Error(`Could not load page ${path}: ${error.message}`);
  return data ? parsePage(data) : null;
}

/** Every live page path, its last change and whether it is noindex (for the sitemap). */
export async function listPagePaths(
  client: Client
): Promise<{ path: string; updated_at: string; noindex: boolean }[]> {
  const { data, error } = await client
    .from('pages')
    .select('path, updated_at, seo')
    .order('path')
    .limit(10000);
  if (error) throw new Error(`Could not list pages: ${error.message}`);
  return data.map((row) => ({
    path: row.path,
    updated_at: row.updated_at,
    noindex: (row.seo as { noindex?: unknown } | null)?.noindex === true
  }));
}

// ── Collections (published rows only) ───────────────────────────────────

/** Rows in the order of `ids` (unknown or unpublished ids are skipped). */
export function inIdOrder<T extends { id: string }>(rows: T[], ids: readonly string[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

type CollectionTable = 'testimonials' | 'faqs' | 'clients' | 'stats' | 'team_members';

async function listPublished<T extends { id: string }>(
  client: Client,
  table: CollectionTable,
  ids: readonly string[] | undefined
): Promise<T[]> {
  if (ids && ids.length === 0) return [];
  let query = client
    .from(table)
    .select('*')
    .eq('published', true)
    .order('sort')
    .order('id')
    .limit(500);
  if (ids) query = query.in('id', [...ids]);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${table}: ${error.message}`);
  const rows = data as unknown as T[];
  return ids ? inIdOrder(rows, ids) : rows;
}

/** Published testimonials: the given ids in that order, or all by sort. */
export function getTestimonials(
  client: Client,
  ids?: readonly string[]
): Promise<TestimonialRow[]> {
  return listPublished(client, 'testimonials', ids && ids.length ? ids : undefined);
}

/** Published FAQs in the order of `ids`. */
export function getFaqs(client: Client, ids: readonly string[]): Promise<FaqRow[]> {
  return listPublished(client, 'faqs', ids);
}

/** Published clients: the given ids in that order, or all by sort. */
export function getClients(client: Client, ids?: readonly string[]): Promise<ClientRow[]> {
  return listPublished(client, 'clients', ids && ids.length ? ids : undefined);
}

/** Published stats in the order of `ids`. */
export function getStats(client: Client, ids: readonly string[]): Promise<StatRow[]> {
  return listPublished(client, 'stats', ids);
}

/** Published team members: the given ids in that order, or all by sort. */
export function getTeam(client: Client, ids?: readonly string[]): Promise<TeamMemberRow[]> {
  return listPublished(client, 'team_members', ids && ids.length ? ids : undefined);
}

/** Media rows by id (duplicates and nulls ignored). */
export async function getMediaMany(
  client: Client,
  ids: readonly (string | null | undefined)[]
): Promise<Map<string, Media>> {
  const wanted = [
    ...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0))
  ];
  if (wanted.length === 0) return new Map();
  const { data, error } = await client.from('media').select('*').in('id', wanted);
  if (error) throw new Error(`Could not load media: ${error.message}`);
  return new Map(data.map((row) => [row.id, row]));
}

export * from './catalog';
