import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pLimit from 'p-limit';
import { downloadMedia, type MediaUse } from './media.ts';
import { getHtml, fetchWithRetry, parseSitemap } from './fetch.ts';
import { parseGlobal, parsePage } from './parse.ts';
import { pageExtractSchema, type PageExtract } from './types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../data');

/** `/` → `index.json`, `/services/aws-engineering` → `services__aws-engineering.json`. */
export function pageFileName(pagePath: string): string {
  const slug = pagePath.replace(/^\/+|\/+$/g, '').replace(/\//g, '__');
  return `${slug || 'index'}.json`;
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      site: { type: 'string' },
      refresh: { type: 'boolean', default: false },
      'no-media': { type: 'boolean', default: false }
    }
  });
  const site = values.site ?? process.env['IMPORT_SITE_URL'];
  if (!site) {
    throw new Error('Pass --site https://www.example.com (or set IMPORT_SITE_URL).');
  }
  const origin = new URL(site).origin;
  const log = (message: string) => process.stdout.write(`${message}\n`);

  const sitemapResponse = await fetchWithRetry(`${origin}/sitemap.xml`);
  if (!sitemapResponse.ok) throw new Error(`sitemap.xml: HTTP ${sitemapResponse.status}`);
  const urls = parseSitemap(await sitemapResponse.text()).filter(
    (u) =>
      new URL(u).hostname.replace(/^www\./, '') === new URL(origin).hostname.replace(/^www\./, '')
  );
  log(`${urls.length} URLs in sitemap.xml`);

  const rawDir = path.join(dataDir, 'raw');
  const pagesDir = path.join(dataDir, 'pages');
  await rm(pagesDir, { recursive: true, force: true });

  const limit = pLimit(3);
  const fetchedAt = new Date().toISOString();
  const pages: PageExtract[] = [];
  const failures: string[] = [];
  await Promise.all(
    urls.map((url) =>
      limit(async () => {
        try {
          const html = await getHtml(url, rawDir, values.refresh);
          const page = pageExtractSchema.parse(parsePage(html, url, fetchedAt));
          await writeJson(path.join(pagesDir, pageFileName(page.path)), page);
          pages.push(page);
          log(`ok   ${page.path}`);
        } catch (error) {
          failures.push(url);
          log(`fail ${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
      })
    )
  );

  const home = urls.find((u) => new URL(u).pathname.replace(/\/+$/, '') === '') ?? `${origin}/`;
  const global = parseGlobal(await getHtml(home, rawDir, false), home);
  await writeJson(path.join(dataDir, 'global.json'), global);

  let mediaCount = 0;
  if (!values['no-media']) {
    const uses: MediaUse[] = pages.flatMap((page) =>
      page.images.map((ref) => ({ ref, pagePath: page.path }))
    );
    if (global.logo) uses.push({ ref: global.logo, pagePath: '(global:logo)' });
    for (const ref of global.footer.images) uses.push({ ref, pagePath: '(global:footer)' });
    const manifest = await downloadMedia(
      uses,
      new URL(origin).hostname,
      path.join(dataDir, 'media'),
      log
    );
    await writeJson(path.join(dataDir, 'media-manifest.json'), manifest);
    mediaCount = manifest.length;
  }

  const summary = {
    site: origin,
    fetchedAt,
    pages: pages.length,
    failures,
    faqs: pages.reduce((n, p) => n + p.faqs.length, 0),
    media: mediaCount,
    byGroup: Object.fromEntries(
      Object.entries(
        pages.reduce<Record<string, number>>((acc, p) => {
          const group = p.path === '/' ? '/' : `/${p.path.split('/')[1] ?? ''}`;
          acc[group] = (acc[group] ?? 0) + 1;
          return acc;
        }, {})
      ).toSorted(([a], [b]) => a.localeCompare(b))
    )
  };
  await writeJson(path.join(dataDir, 'summary.json'), summary);
  log(JSON.stringify(summary, null, 2));
  if (failures.length > 0) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`
    );
    process.exitCode = 1;
  });
}
