import { cacheLife, cacheTag } from 'next/cache';
import { ImageResponse } from 'next/og';
import { OgCardView, ogColors, ogTitle } from '@/lib/og';
import { ogSubject } from '@/lib/og-subject';
import { pathFromSegments } from '@/lib/pages';
import { SITE_SETTINGS_TAG, loadSiteSettings } from '@/lib/site-settings';

const SIZE = { width: 1200, height: 630 } as const;

/**
 * The PNG for one path, or null when nothing is published there. Rendering an image costs CPU, so
 * the bytes are cached and re-rendered only when that content or the site settings are published.
 */
async function renderOgImage(path: string): Promise<Uint8Array | null> {
  'use cache';
  cacheLife('max');
  const settings = await loadSiteSettings();
  const subject = await ogSubject(path, settings.tagline ?? settings.name);
  cacheTag(SITE_SETTINGS_TAG, ...(subject?.tags ?? []));
  if (!subject) return null;
  const image = new ImageResponse(
    <OgCardView
      siteName={settings.name}
      label={subject.label}
      title={ogTitle(subject.title)}
      colors={ogColors(settings.theme)}
    />,
    SIZE
  );
  return new Uint8Array(await image.arrayBuffer());
}

/**
 * GET /og (home) and /og/<path>: the generated 1200×630 social image for a CMS page or a service,
 * industry, case study or post. Unknown paths are 404.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ path?: string[] }> }
): Promise<Response> {
  const segments = (await context.params).path ?? [];
  const path = segments.length ? pathFromSegments(segments) : '/';
  const bytes = path ? await renderOgImage(path) : null;
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400'
    }
  });
}
