import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { imageSize } from 'image-size';
import { z } from 'zod';
import {
  mediaManifestEntrySchema,
  pageExtractSchema,
  type MediaManifestEntry,
  type PageExtract
} from '../types.ts';
import {
  buildClients,
  buildFaqs,
  buildPages,
  buildStats,
  buildTeam,
  buildTestimonials,
  supplementsSchema,
  type BuildContext,
  type Link,
  type NavGroup
} from './build.ts';
import {
  buildCaseStudies,
  buildCategories,
  buildIndustries,
  buildLegalPages,
  buildListingPages,
  buildPosts,
  buildServices,
  homeCaseStudiesBlock
} from './catalog.ts';
import { storagePath } from './ids.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const toolRoot = path.resolve(here, '../..');
const dataDir = path.join(toolRoot, 'data');
const generatedDir = path.resolve(toolRoot, '../../assets/generated');

const UPLOADABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif'
};

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  IMPORT_ADMIN_EMAIL: z.email(),
  IMPORT_ADMIN_PASSWORD: z.string().min(8)
});

type Step = 'media' | 'collections' | 'catalog' | 'pages';
const log = (message: string) => process.stdout.write(`${message}\n`);

async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(JSON.parse(await readFile(file, 'utf8')));
}

async function loadPages(): Promise<Map<string, PageExtract>> {
  const dir = path.join(dataDir, 'pages');
  const pages = new Map<string, PageExtract>();
  for (const file of await readdir(dir)) {
    const page = await readJson(path.join(dir, file), pageExtractSchema);
    pages.set(page.path, page);
  }
  return pages;
}

function humanAlt(file: string): string {
  return path.basename(file, path.extname(file)).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

interface UploadItem {
  key: string;
  file: string;
  storage: string;
  mime: string;
  alt: string;
}

/** Uploads each file once and registers it; returns key → media id. Re-runs reuse existing rows. */
async function uploadMedia(
  db: SupabaseClient,
  items: UploadItem[],
  dryRun: boolean
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const { data: existing, error } = await db
    .from('media')
    .select('id, path')
    .in(
      'path',
      items.map((i) => i.storage)
    );
  if (error) throw new Error(`media lookup: ${error.message}`);
  const byPath = new Map(
    (existing ?? []).map((row: { id: string; path: string }) => [row.path, row.id])
  );

  for (const item of items) {
    const known = byPath.get(item.storage);
    if (known) {
      ids.set(item.key, known);
      continue;
    }
    if (dryRun) {
      log(`would upload ${item.storage}`);
      continue;
    }
    const bytes = await readFile(item.file);
    const size = imageSize(bytes);
    const upload = await db.storage
      .from('media')
      .upload(item.storage, bytes, { contentType: item.mime, upsert: false });
    if (upload.error && !/exists|duplicate/i.test(upload.error.message)) {
      throw new Error(`upload ${item.storage}: ${upload.error.message}`);
    }
    const { data: id, error: regError } = await db.rpc('register_media', {
      p_path: item.storage,
      p_width: size.width ?? 0,
      p_height: size.height ?? 0,
      p_mime: item.mime,
      p_bytes: bytes.byteLength,
      p_alt: item.alt
    });
    if (regError) throw new Error(`register ${item.storage}: ${regError.message}`);
    ids.set(item.key, id as string);
    log(`media ${item.storage}`);
  }
  return ids;
}

async function mediaItems(knownBroken: string[]): Promise<UploadItem[]> {
  const manifest = await readJson(
    path.join(dataDir, 'media-manifest.json'),
    z.array(mediaManifestEntrySchema)
  );
  const broken = new Set(knownBroken);
  const items: UploadItem[] = manifest
    .filter(
      (m: MediaManifestEntry) => UPLOADABLE.has(m.mime) && !broken.has(new URL(m.src).pathname)
    )
    .map((m) => ({
      key: m.src,
      file: path.join(dataDir, 'media', m.file),
      storage: storagePath(m.file),
      mime: m.mime,
      alt: m.alt || humanAlt(m.file)
    }));
  let generated: string[] = [];
  try {
    generated = await readdir(generatedDir);
  } catch {
    // no generated assets
  }
  for (const file of generated) {
    const mime = MIME_BY_EXT[path.extname(file).toLowerCase()];
    if (!mime) continue;
    items.push({
      key: `generated/${file}`,
      file: path.join(generatedDir, file),
      storage: storagePath(`generated/${file}`),
      mime,
      alt: humanAlt(file)
    });
  }
  return items;
}

/** Service categories = the groups of the published header navigation. */
async function navData(db: SupabaseClient): Promise<{ groups: NavGroup[]; links: Link[] }> {
  const { data, error } = await db
    .from('globals')
    .select('data')
    .eq('key', 'header_nav')
    .maybeSingle();
  if (error) throw new Error(`header_nav: ${error.message}`);
  const nav = z
    .object({
      items: z.array(
        z.object({
          groups: z
            .array(
              z.object({
                title: z.string(),
                href: z.string().nullish(),
                links: z.array(z.object({ label: z.string(), href: z.string() }))
              })
            )
            .optional()
        })
      )
    })
    .parse(data?.data ?? { items: [] });
  const withGroups = nav.items
    .map((i) => i.groups ?? [])
    .toSorted((a, b) => b.length - a.length)[0];
  const links = nav.items.flatMap((i) => (i.groups ?? []).flatMap((g) => g.links));
  return {
    groups: (withGroups ?? []).map((g) => ({
      title: g.title,
      href: g.href ?? null,
      links: g.links
    })),
    links
  };
}

/** save_draft + apply_publish: the same validated path the admin uses. */
async function publish(
  db: SupabaseClient,
  entityType: string,
  key: string,
  payload: unknown,
  label: string,
  dryRun: boolean
): Promise<void> {
  if (dryRun) {
    log(`would publish ${entityType} ${label}`);
    return;
  }
  const { data: queueId, error } = await db.rpc('save_draft', {
    p_entity_type: entityType,
    p_entity_key: key,
    p_payload: payload,
    p_label: `import: ${label}`
  });
  if (error) throw new Error(`save_draft ${entityType} ${label}: ${error.message}`);
  const { error: publishError } = await db.rpc('apply_publish', { p_queue_id: queueId });
  if (publishError)
    throw new Error(`apply_publish ${entityType} ${label}: ${publishError.message}`);
  log(`published ${entityType} ${label}`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      only: { type: 'string', multiple: true },
      'dry-run': { type: 'boolean', default: false }
    }
  });
  const steps = new Set<Step>(
    (values.only?.length ? values.only : ['media', 'collections', 'catalog', 'pages']) as Step[]
  );
  const dryRun = values['dry-run'];
  const env = envSchema.parse(process.env);

  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { error: authError } = await db.auth.signInWithPassword({
    email: env.IMPORT_ADMIN_EMAIL,
    password: env.IMPORT_ADMIN_PASSWORD
  });
  if (authError) throw new Error(`sign in: ${authError.message}`);

  const supplements = await readJson(path.join(dataDir, 'supplements.json'), supplementsSchema);
  const pages = await loadPages();

  // Media is always resolved (uploaded only when the step is selected) so the builders get ids.
  const items = await mediaItems(supplements.knownBrokenMedia);
  const mediaIds = await uploadMedia(db, items, dryRun || !steps.has('media'));

  const nav = await navData(db);
  const ctx: BuildContext = {
    pages,
    supplements,
    media: (key) => mediaIds.get(key) ?? null,
    serviceGroups: nav.groups
  };

  if (steps.has('collections')) {
    for (const row of buildStats(ctx)) await publish(db, 'stat', row.id, row, row.label, dryRun);
    for (const row of buildTestimonials(ctx)) {
      await publish(db, 'testimonial', row.id, row, row.author, dryRun);
    }
    for (const row of buildFaqs(ctx, [...pages.keys()].toSorted())) {
      await publish(db, 'faq', row.id, row, row.question.slice(0, 40), dryRun);
    }
    for (const row of buildClients(ctx)) await publish(db, 'client', row.id, row, row.name, dryRun);
    for (const row of buildTeam(ctx))
      await publish(db, 'team_member', row.id, row, row.name, dryRun);
  }

  if (steps.has('catalog')) {
    for (const row of buildCategories(ctx)) {
      await publish(db, 'service_category', row.id, row, row.name, dryRun);
    }
    const industries = buildIndustries(ctx, nav.links);
    for (const row of industries) await publish(db, 'industry', row.id, row, row.slug, dryRun);
    const services = buildServices(ctx, nav.links);
    for (const row of services) await publish(db, 'service', row.id, row, row.slug, dryRun);
    for (const row of buildCaseStudies(ctx, services, industries)) {
      await publish(db, 'case_study', row.id, row, row.slug, dryRun);
    }
    for (const row of buildPosts(ctx)) await publish(db, 'post', row.id, row, row.slug, dryRun);
  }

  if (steps.has('pages')) {
    const pagesToPublish = [...buildPages(ctx), ...buildListingPages(ctx), ...buildLegalPages(ctx)];
    const home = pagesToPublish.find((p) => p.path === '/');
    if (home) {
      // After the industries (field notes), as in Halyard: field notes, then sessions.
      const at = home.sections.findIndex(
        (s) =>
          s.type === 'collection_grid' &&
          (s.data as { collection?: string }).collection === 'industries'
      );
      home.sections.splice(at >= 0 ? at + 1 : home.sections.length, 0, homeCaseStudiesBlock(ctx));
    }
    for (const page of pagesToPublish) await publish(db, 'page', page.id, page, page.path, dryRun);
  }
  await db.auth.signOut();
  log('import finished');
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
