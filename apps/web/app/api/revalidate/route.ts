import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { redirectStore } from '@/lib/redirect-store';
import { REDIRECTS_TAG } from '@/lib/redirects';

/** Shortest REVALIDATE_SECRET accepted; .env.example generates 64 hex characters. */
const MIN_SECRET_LENGTH = 32;

/** Largest request body read, in bytes. A valid body (20 tags of 64 chars) is far smaller. */
const MAX_BODY_BYTES = 4096;

/** Cache tags: lower-case letters, digits, ':', '-' and '_' (global keys such as header_nav). */
const TAG = /^[a-z0-9:_-]{1,64}$/;

const bodySchema = z.object({
  tags: z
    .array(z.string().regex(TAG, 'each tag must match /^[a-z0-9:_-]{1,64}$/'))
    .min(1, 'tags must contain at least one tag')
    .max(20, 'tags must contain at most 20 tags')
});

/**
 * Constant-time comparison. Both values are hashed first so the buffers always have equal
 * length and neither the content nor the length of the secret leaks through timing.
 */
function secretsMatch(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/revalidate
 * Header `x-revalidate-secret: <REVALIDATE_SECRET>`, body `{ "tags": ["site-settings", ...] }`.
 *
 * Called by the admin after a publish. Each tag is expired immediately (`{ expire: 0 }`): the
 * caller is another app, so updateTag is not available, and an admin who publishes expects the
 * next page view to show the change rather than one stale view first.
 *
 * 500 when REVALIDATE_SECRET is missing or too short, 401 on a wrong secret, 413 on an oversized
 * body, 400 on an invalid body, 200 `{ revalidated: string[] }` on success. Other methods get
 * Next.js's 405 because only POST is exported.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    console.error(
      `[revalidate] REVALIDATE_SECRET is not set or shorter than ${MIN_SECRET_LENGTH} characters`
    );
    return json({ error: 'Revalidation is not configured' }, 500);
  }

  if (!secretsMatch(request.headers.get('x-revalidate-secret') ?? '', secret)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return json({ error: 'Request body is too large' }, 413);
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    return json({ error: 'Request body is too large' }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Body must be JSON: { "tags": string[] }' }, 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: 'Invalid body', issues: parsed.error.issues.map((issue) => issue.message) },
      400
    );
  }

  const tags = [...new Set(parsed.data.tags)];
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  // The proxy keeps the redirect map in memory (it cannot use cache tags); drop it so the next
  // request reloads it. On hosts where the proxy runs elsewhere it refreshes within its TTL.
  if (tags.includes(REDIRECTS_TAG)) redirectStore().invalidate();
  return json({ revalidated: tags }, 200);
}
