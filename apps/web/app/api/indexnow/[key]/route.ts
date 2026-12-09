import { cacheLife, cacheTag } from 'next/cache';
import { indexNowKey } from '@/lib/site-data';
import { SITE_SETTINGS_TAG, loadSiteSettings } from '@/lib/site-settings';

const KEY = /^[a-f0-9]{32}$/;

async function configuredKey(): Promise<string | null> {
  'use cache';
  cacheTag(SITE_SETTINGS_TAG);
  cacheLife('max');
  return indexNowKey((await loadSiteSettings()).seo);
}

/**
 * The IndexNow key file, served at /<key>.txt through the proxy. Only the key stored in
 * site_settings.seo.indexnow_key (32 lower-case hex characters) is answered; anything else is 404.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
): Promise<Response> {
  const { key } = await context.params;
  const configured = KEY.test(key) ? await configuredKey() : null;
  if (!configured || configured !== key) return new Response('Not found', { status: 404 });
  return new Response(configured, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
