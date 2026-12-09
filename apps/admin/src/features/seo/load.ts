import 'server-only';
import { catalogPath, headingOutline } from '@ephoenix/content';
import { getSiteSettings } from '@ephoenix/db/queries';
import { requireAdmin } from '@/lib/auth';
import { applyTitleTemplate } from '@/features/pages/serp';
import type { Db } from '@/features/publishing/core';
import { pastEnd } from '@/lib/page-range';
import { contentRefs, seoChecklist, type CheckItem } from './checklist';

export const SEO_KINDS = {
  page: { label: 'Pages', table: 'pages', titleField: 'title', content: 'sections' },
  service: { label: 'Services', table: 'services', titleField: 'title', content: 'sections' },
  industry: { label: 'Industries', table: 'industries', titleField: 'name', content: 'sections' },
  case_study: {
    label: 'Case studies',
    table: 'case_studies',
    titleField: 'title',
    content: 'sections'
  },
  post: { label: 'Blog posts', table: 'posts', titleField: 'title', content: 'body' }
} as const;
export type SeoKind = keyof typeof SEO_KINDS;
export const isSeoKind = (v: string): v is SeoKind => Object.hasOwn(SEO_KINDS, v);

type Row = Record<string, unknown>;
type Seo = {
  title?: string | null;
  description?: string | null;
  og_image_media_id?: string | null;
  noindex?: boolean;
};

export interface SeoEntry {
  kind: SeoKind;
  id: string;
  title: string;
  path: string;
  searchTitle: string;
  description: string | null;
  ogImageId: string | null;
  noindex: boolean;
  items: CheckItem[];
  score: number;
}

const pathOf = (kind: SeoKind, row: Row) =>
  kind === 'page' ? String(row.path) : (catalogPath(kind, String(row.slug)) ?? '/');

/** Every public path (live pages, published catalogue rows) and redirect source, for broken-link checks. */
async function knownPaths(supabase: Db) {
  const [pages, services, industries, cases, posts, redirects] = await Promise.all([
    supabase.from('pages').select('path').limit(5000),
    supabase.from('services').select('slug').eq('published', true).limit(5000),
    supabase.from('industries').select('slug').eq('published', true).limit(5000),
    supabase.from('case_studies').select('slug').eq('published', true).limit(5000),
    supabase.from('posts').select('slug').eq('published', true).limit(5000),
    supabase.from('redirects').select('source_path').limit(10000)
  ]);
  const set = new Set<string>();
  for (const r of pages.data ?? []) set.add(r.path);
  for (const r of services.data ?? []) set.add(`/services/${r.slug}`);
  for (const r of industries.data ?? []) set.add(`/industries/${r.slug}`);
  for (const r of cases.data ?? []) set.add(`/case-studies/${r.slug}`);
  for (const r of posts.data ?? []) set.add(`/blog/${r.slug}`);
  for (const r of redirects.data ?? []) set.add(r.source_path);
  return set;
}

type LoadOptions = { page?: number; id?: string; pageSize?: number };

/** Scores rows of one kind for the signed-in admin (the SEO screens). */
export async function loadSeoEntries(kind: SeoKind, opts: LoadOptions = {}) {
  const { supabase } = await requireAdmin();
  return loadSeoEntriesWith(supabase, kind, opts);
}

/**
 * Scores rows of one kind with the given client (the admin's, or an agent's for the MCP
 * seo_report tool): one page of the table, scored with the checklist.
 */
export async function loadSeoEntriesWith(supabase: Db, kind: SeoKind, opts: LoadOptions = {}) {
  const def = SEO_KINDS[kind];
  const pageSize = opts.pageSize ?? 25;
  const from = ((opts.page ?? 1) - 1) * pageSize;

  // The tables share these columns; the union type is narrowed for the query builder.
  let query = supabase
    .from(def.table as 'services')
    .select('*', { count: 'exact' })
    .order((kind === 'page' ? 'path' : 'slug') as 'slug')
    .range(from, from + pageSize - 1);
  if (opts.id) query = query.eq('id', opts.id);
  if (kind !== 'page') query = query.eq('published', true);
  const [{ data, error, count }, settings, known] = await Promise.all([
    query,
    getSiteSettings(supabase),
    knownPaths(supabase)
  ]);
  // A page past the last row is empty, not an error.
  const past = pastEnd(error);
  if (error && !past) throw error;
  const rows = (past ? [] : (data ?? [])) as unknown as Row[];

  const refs = rows.map((row) => contentRefs(row[def.content]));
  const mediaIds = [
    ...new Set([
      ...refs.flatMap((r) => r.media),
      ...rows.map((r) => (r.seo as Seo)?.og_image_media_id).filter(Boolean)
    ])
  ] as string[];
  const { data: media } = mediaIds.length
    ? await supabase.from('media').select('id, alt').in('id', mediaIds)
    : { data: [] as { id: string; alt: string }[] };
  const withAlt = new Set((media ?? []).filter((m) => m.alt.trim()).map((m) => m.id));
  // The templates shared sections show, so their headings count in the outline checks.
  const templateIds = [
    ...new Set(
      rows.flatMap((row) =>
        Array.isArray(row.sections)
          ? (row.sections as Row[]).flatMap((s) =>
              s?.type === 'shared_section' && typeof (s.data as Row)?.templateId === 'string'
                ? [(s.data as Row).templateId as string]
                : []
            )
          : []
      )
    )
  ];
  const { data: templateRows, error: templateError } = templateIds.length
    ? await supabase.from('section_templates').select('id, sections').in('id', templateIds)
    : { data: [], error: null };
  if (templateError) throw templateError;
  const templates = new Map(
    (templateRows ?? []).map((t) => [t.id, Array.isArray(t.sections) ? t.sections[0] : null])
  );
  const siteSeo = (settings.seo ?? {}) as {
    title_template?: string;
    default_description?: string | null;
  };

  const entries: SeoEntry[] = rows.map((row, i) => {
    const seo = (row.seo ?? {}) as Seo;
    const title = String(row[def.titleField] ?? '');
    const searchTitle = seo.title?.trim()
      ? seo.title
      : applyTitleTemplate(siteSeo.title_template || '%s', title, settings.name);
    const description =
      seo.description ??
      (kind === 'post' ? String(row.excerpt ?? '') : row.summary ? String(row.summary) : null);
    const r = refs[i]!;
    const { items, score } = seoChecklist({
      title,
      searchTitle,
      description,
      noindex: seo.noindex === true,
      hasShareImage: Boolean(
        seo.og_image_media_id || row.cover_media_id || settings.og_image_media_id
      ),
      // A post's body renders under its title, like a rich-text section.
      outline: headingOutline({
        title,
        sections:
          def.content === 'sections'
            ? (row.sections as unknown[] | null)
            : [{ id: 'body', type: 'rich_text', data: { body: row.body } }],
        templates
      }),
      mediaIds: r.media,
      mediaWithAlt: withAlt,
      internalLinks: r.links,
      brokenLinks: r.links.filter((l) => !known.has(l)),
      words: r.words
    });
    return {
      kind,
      id: String(row.id),
      title,
      path: pathOf(kind, row),
      searchTitle,
      description,
      ogImageId:
        seo.og_image_media_id ??
        (row.cover_media_id as string | null) ??
        settings.og_image_media_id,
      noindex: seo.noindex === true,
      items,
      score
    };
  });
  return { entries, total: past ? past.total : (count ?? 0), pageSize, siteName: settings.name };
}
