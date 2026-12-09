import { pageSeoSchema, richTextSchema, type RichText, type Section } from '@ephoenix/content';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from './database.types';
import { parseSections } from './queries';

/*
 * Catalogue reads: service categories, services, industries, case studies, posts, tags and
 * authors. Every query returns published rows only (RLS for anon; an explicit filter for signed-in
 * clients) and does its filtering, ordering and paging in SQL.
 */

type Client = SupabaseClient<Database>;

export interface EntitySeo {
  title: string | null;
  description: string | null;
  og_image_media_id: string | null;
  noindex: boolean;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sort: number;
}

export interface Service {
  id: string;
  slug: string;
  category_id: string;
  title: string;
  summary: string;
  seo: EntitySeo;
  sections: Section[];
  industry_ids: string[];
  sort: number;
  updated_at: string;
}

export interface ServiceWithCategory extends Service {
  category: ServiceCategory | null;
}

export interface Industry {
  id: string;
  slug: string;
  name: string;
  summary: string;
  /** A small square mark for the industries gallery. */
  icon_media_id: string | null;
  seo: EntitySeo;
  sections: Section[];
  sort: number;
  updated_at: string;
}

export interface CaseStudyFacts {
  duration: string | null;
  industry: string | null;
  services: string | null;
  technologies: string[];
}

export interface CaseStudy {
  id: string;
  slug: string;
  title: string;
  client_name: string | null;
  summary: string;
  cover_media_id: string | null;
  /** A short muted clip (a video in the media library) for the showcase card. */
  video_media_id: string | null;
  /** The full video: a YouTube or Vimeo link, opened in a popup. */
  video_url: string | null;
  facts: CaseStudyFacts;
  sections: Section[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: EntitySeo;
  updated_at: string;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_media_id: string | null;
  author_id: string | null;
  body: RichText;
  tag_ids: string[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: EntitySeo;
  updated_at: string;
  reading_minutes: number;
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
}

export interface Author {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  avatar_media_id: string | null;
  same_as: string[];
}

export type SlugKind = 'service' | 'industry' | 'case_study' | 'post';

export interface SlugRow {
  slug: string;
  updated_at: string;
  noindex: boolean;
}

export interface ListPostsOptions {
  page: number;
  pageSize: number;
  tagSlug?: string;
  serviceId?: string;
  industryId?: string;
}

export interface ListCaseStudiesOptions {
  ids?: readonly string[];
  serviceId?: string;
  industryId?: string;
  limit?: number;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid = z.uuid();
const EMPTY_BODY: RichText = richTextSchema.parse({
  root: { type: 'root', children: [] }
});

const factsSchema = z.object({
  duration: z.string().nullable().catch(null),
  industry: z.string().nullable().catch(null),
  services: z.string().nullable().catch(null),
  technologies: z.array(z.string()).catch([])
});

function seoOf(label: string, value: unknown): EntitySeo {
  const parsed = pageSeoSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  console.error(`${label}: invalid SEO settings, using defaults`, parsed.error.issues[0]);
  return pageSeoSchema.parse({});
}

function fail(what: string, message: string): never {
  throw new Error(`Could not load ${what}: ${message}`);
}

/** A slug that can never match a row: invalid input never reaches the database. */
function validSlug(slug: string): boolean {
  return slug.length <= 120 && SLUG.test(slug);
}

/* ── Mappers ────────────────────────────────────────────────────────────── */

const CATEGORY_COLUMNS = 'id, slug, name, description, sort';
const SERVICE_COLUMNS =
  'id, slug, category_id, title, summary, seo, sections, industry_ids, sort, updated_at';
const INDUSTRY_COLUMNS = 'id, slug, name, summary, icon_media_id, seo, sections, sort, updated_at';
const CASE_STUDY_COLUMNS =
  'id, slug, title, client_name, summary, cover_media_id, video_media_id, video_url, facts, sections, service_ids, industry_ids, published_at, seo, updated_at';
const POST_COLUMNS =
  'id, slug, title, excerpt, cover_media_id, author_id, body, tag_ids, service_ids, industry_ids, published_at, seo, updated_at, reading_minutes';

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

export function toService(row: Pick<Row<'services'>, keyof Service>): Service {
  return {
    id: row.id,
    slug: row.slug,
    category_id: row.category_id,
    title: row.title,
    summary: row.summary,
    seo: seoOf(`Service ${row.slug}`, row.seo),
    sections: parseSections(`Service ${row.slug}`, row.sections),
    industry_ids: row.industry_ids,
    sort: row.sort,
    updated_at: row.updated_at
  };
}

export function toIndustry(row: Pick<Row<'industries'>, keyof Industry>): Industry {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    icon_media_id: row.icon_media_id,
    seo: seoOf(`Industry ${row.slug}`, row.seo),
    sections: parseSections(`Industry ${row.slug}`, row.sections),
    sort: row.sort,
    updated_at: row.updated_at
  };
}

export function toCaseStudy(row: Pick<Row<'case_studies'>, keyof CaseStudy>): CaseStudy {
  const facts = factsSchema.safeParse(row.facts);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    client_name: row.client_name,
    summary: row.summary,
    cover_media_id: row.cover_media_id,
    video_media_id: row.video_media_id,
    video_url: row.video_url,
    facts: facts.success
      ? facts.data
      : { duration: null, industry: null, services: null, technologies: [] },
    sections: parseSections(`Case study ${row.slug}`, row.sections),
    service_ids: row.service_ids,
    industry_ids: row.industry_ids,
    published_at: row.published_at,
    seo: seoOf(`Case study ${row.slug}`, row.seo),
    updated_at: row.updated_at
  };
}

export function toPost(row: Pick<Row<'posts'>, keyof Post>): Post {
  const body = richTextSchema.safeParse(row.body);
  if (!body.success) console.error(`Post ${row.slug}: invalid body`, body.error.issues[0]);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    cover_media_id: row.cover_media_id,
    author_id: row.author_id,
    body: body.success ? body.data : EMPTY_BODY,
    tag_ids: row.tag_ids,
    service_ids: row.service_ids,
    industry_ids: row.industry_ids,
    published_at: row.published_at,
    seo: seoOf(`Post ${row.slug}`, row.seo),
    updated_at: row.updated_at,
    reading_minutes: row.reading_minutes
  };
}

/* ── Queries ────────────────────────────────────────────────────────────── */

export async function listServiceCategories(client: Client): Promise<ServiceCategory[]> {
  const { data, error } = await client
    .from('service_categories')
    .select(CATEGORY_COLUMNS)
    .eq('published', true)
    .order('sort')
    .order('name');
  if (error) fail('service categories', error.message);
  return data;
}

export async function listServices(
  client: Client,
  options: { categoryId?: string } = {}
): Promise<Service[]> {
  let query = client.from('services').select(SERVICE_COLUMNS).eq('published', true);
  if (options.categoryId !== undefined) {
    if (!uuid.safeParse(options.categoryId).success) return [];
    query = query.eq('category_id', options.categoryId);
  }
  const { data, error } = await query.order('sort').order('title').limit(500);
  if (error) fail('services', error.message);
  return data.map(toService);
}

export async function getServiceBySlug(
  client: Client,
  slug: string
): Promise<ServiceWithCategory | null> {
  if (!validSlug(slug)) return null;
  const { data, error } = await client
    .from('services')
    .select(`${SERVICE_COLUMNS}, category:service_categories(${CATEGORY_COLUMNS}, published)`)
    .eq('published', true)
    .eq('slug', slug)
    .maybeSingle();
  if (error) fail(`service ${slug}`, error.message);
  if (!data) return null;
  const { category, ...service } = data;
  return {
    ...toService(service),
    category:
      category && category.published
        ? {
            id: category.id,
            slug: category.slug,
            name: category.name,
            description: category.description,
            sort: category.sort
          }
        : null
  };
}

export async function listIndustries(client: Client): Promise<Industry[]> {
  const { data, error } = await client
    .from('industries')
    .select(INDUSTRY_COLUMNS)
    .eq('published', true)
    .order('sort')
    .order('name')
    .limit(200);
  if (error) fail('industries', error.message);
  return data.map(toIndustry);
}

export async function getIndustryBySlug(client: Client, slug: string): Promise<Industry | null> {
  if (!validSlug(slug)) return null;
  const { data, error } = await client
    .from('industries')
    .select(INDUSTRY_COLUMNS)
    .eq('published', true)
    .eq('slug', slug)
    .maybeSingle();
  if (error) fail(`industry ${slug}`, error.message);
  return data ? toIndustry(data) : null;
}

/** Case studies: the given ids in that order, else newest first, optionally by service or industry. */
export async function listCaseStudies(
  client: Client,
  options: ListCaseStudiesOptions = {}
): Promise<CaseStudy[]> {
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 12), 1), 50);
  let query = client.from('case_studies').select(CASE_STUDY_COLUMNS).eq('published', true);
  if (options.ids && options.ids.length > 0) {
    const ids = options.ids.filter((id) => uuid.safeParse(id).success);
    if (ids.length === 0) return [];
    const { data, error } = await query.in('id', ids);
    if (error) fail('case studies', error.message);
    const byId = new Map(data.map((row) => [row.id, toCaseStudy(row)]));
    return ids.flatMap((id) => byId.get(id) ?? []).slice(0, limit);
  }
  if (options.serviceId !== undefined) {
    if (!uuid.safeParse(options.serviceId).success) return [];
    query = query.contains('service_ids', [options.serviceId]);
  }
  if (options.industryId !== undefined) {
    if (!uuid.safeParse(options.industryId).success) return [];
    query = query.contains('industry_ids', [options.industryId]);
  }
  const { data, error } = await query
    .order('published_at', { ascending: false })
    .order('id')
    .limit(limit);
  if (error) fail('case studies', error.message);
  return data.map(toCaseStudy);
}

export async function getCaseStudyBySlug(client: Client, slug: string): Promise<CaseStudy | null> {
  if (!validSlug(slug)) return null;
  const { data, error } = await client
    .from('case_studies')
    .select(CASE_STUDY_COLUMNS)
    .eq('published', true)
    .eq('slug', slug)
    .maybeSingle();
  if (error) fail(`case study ${slug}`, error.message);
  return data ? toCaseStudy(data) : null;
}

/** One page of posts, newest first, with the total count for pagination. */
export async function listPosts(
  client: Client,
  options: ListPostsOptions
): Promise<{ items: Post[]; total: number }> {
  const page = Math.min(Math.max(Math.trunc(options.page), 1), 1000);
  const pageSize = Math.min(Math.max(Math.trunc(options.pageSize), 1), 24);
  const empty = { items: [], total: 0 };

  // Resolve the filters once; invalid input means an empty result, never a query.
  let tagId: string | undefined;
  if (options.tagSlug !== undefined) {
    if (!validSlug(options.tagSlug)) return empty;
    const { data: tag, error } = await client
      .from('tags')
      .select('id')
      .eq('published', true)
      .eq('slug', options.tagSlug)
      .maybeSingle();
    if (error) fail(`tag ${options.tagSlug}`, error.message);
    if (!tag) return empty;
    tagId = tag.id;
  }
  for (const id of [options.serviceId, options.industryId]) {
    if (id !== undefined && !uuid.safeParse(id).success) return empty;
  }
  const filtered = <Q extends { contains: (column: string, value: string[]) => Q }>(
    query: Q
  ): Q => {
    let q = query;
    if (tagId) q = q.contains('tag_ids', [tagId]);
    if (options.serviceId) q = q.contains('service_ids', [options.serviceId]);
    if (options.industryId) q = q.contains('industry_ids', [options.industryId]);
    return q;
  };

  const from = (page - 1) * pageSize;
  const { data, error, count } = await filtered(
    client.from('posts').select(POST_COLUMNS, { count: 'exact' }).eq('published', true)
  )
    .order('published_at', { ascending: false })
    .order('id')
    .range(from, from + pageSize - 1);
  // PostgREST answers 416 (PGRST103) for a page past the end: that is an empty page, not an error.
  if (error?.code === 'PGRST103') {
    const { count: total, error: countError } = await filtered(
      client.from('posts').select('id', { count: 'exact', head: true }).eq('published', true)
    );
    if (countError) fail('posts', countError.message);
    return { items: [], total: total ?? 0 };
  }
  if (error) fail('posts', error.message);
  return { items: data.map(toPost), total: count ?? data.length };
}

export async function getPostBySlug(client: Client, slug: string): Promise<Post | null> {
  if (!validSlug(slug)) return null;
  const { data, error } = await client
    .from('posts')
    .select(POST_COLUMNS)
    .eq('published', true)
    .eq('slug', slug)
    .maybeSingle();
  if (error) fail(`post ${slug}`, error.message);
  return data ? toPost(data) : null;
}

export async function getAuthorById(client: Client, id: string): Promise<Author | null> {
  if (!uuid.safeParse(id).success) return null;
  const { data, error } = await client
    .from('authors')
    .select('id, slug, name, bio, avatar_media_id, same_as')
    .eq('published', true)
    .eq('id', id)
    .maybeSingle();
  if (error) fail(`author ${id}`, error.message);
  return data;
}

export async function listTags(client: Client): Promise<Tag[]> {
  const { data, error } = await client
    .from('tags')
    .select('id, slug, name')
    .eq('published', true)
    .order('name')
    .limit(500);
  if (error) fail('tags', error.message);
  return data;
}

const SLUG_TABLES = {
  service: 'services',
  industry: 'industries',
  case_study: 'case_studies',
  post: 'posts'
} as const satisfies Record<SlugKind, keyof Database['public']['Tables']>;

/** Slugs for static params and sitemaps, with last change and noindex. */
export async function listSlugs(client: Client, kind: SlugKind): Promise<SlugRow[]> {
  const table = SLUG_TABLES[kind];
  const { data, error } = await client
    .from(table)
    .select('slug, updated_at, seo')
    .eq('published', true)
    .order('slug')
    .limit(5000);
  if (error) fail(`${kind} slugs`, error.message);
  return data.map((row) => ({
    slug: row.slug,
    updated_at: row.updated_at,
    noindex: (row.seo as { noindex?: unknown } | null)?.noindex === true
  }));
}
