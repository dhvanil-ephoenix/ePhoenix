import { createPublicClient } from '@ephoenix/db/public';
import { getPreviewDrafts } from '@ephoenix/db/queries';
import { cookies, draftMode } from 'next/headers';
import { cache } from 'react';
import { z } from 'zod';

/** httpOnly cookie that holds the raw preview token while draft mode is on. */
export const PREVIEW_COOKIE = 'site_preview';

/** Preview tokens live 30 minutes in the database; the cookie matches. */
export const PREVIEW_MAX_AGE_SECONDS = 30 * 60;

/** Raw tokens are 32 random bytes as 64 lower-case hex characters. */
export const previewTokenSchema = z.string().regex(/^[0-9a-f]{64}$/);

export type PreviewDraft = { entity_type: string; entity_key: string; payload: unknown };

/**
 * The preview token from the cookie, only while draft mode is on. Outside draft mode no cookie is
 * read at all, so cached pages stay static for every other visitor.
 */
export async function getPreviewToken(): Promise<string | null> {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return null;
  const raw = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const parsed = previewTokenSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Drafts for a token, fetched once per request. Unknown or expired tokens give []. */
export const loadPreviewDrafts = cache(async (token: string): Promise<PreviewDraft[]> => {
  const rows = await getPreviewDrafts(createPublicClient(), token);
  return rows.map((row) => ({
    entity_type: row.entity_type,
    entity_key: row.entity_key,
    payload: row.payload as unknown
  }));
});

/** The current request's drafts, or [] outside draft mode. */
export async function currentDrafts(): Promise<PreviewDraft[]> {
  const token = await getPreviewToken();
  return token ? loadPreviewDrafts(token) : [];
}

/** Payload of the draft for one entity, if this preview carries one. */
export function findDraft(
  drafts: readonly PreviewDraft[],
  entityType: string,
  entityKey: string
): unknown {
  return drafts.find((d) => d.entity_type === entityType && d.entity_key === entityKey)?.payload;
}
