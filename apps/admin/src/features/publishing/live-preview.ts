'use server';

import {
  LIVE_PREVIEW_TTL_SECONDS,
  MIN_SECRET_LENGTH,
  isLivePreviewKind,
  signPreviewSession
} from '@ephoenix/content/live-preview';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';

/**
 * A live preview session for one item: a token the site's /preview/live frame checks before it
 * renders what the editor sends. Signed with LIVE_PREVIEW_SECRET (shared with the site), for the
 * signed-in admin only. It carries no content and grants nothing else; the builder renews it
 * before it expires.
 */
export async function mintLivePreviewSession(
  kind: string,
  key: string
): Promise<ActionResult<{ token: string; expiresAt: number }>> {
  return runAction(async () => {
    const { user } = await requireAdmin();
    if (!isLivePreviewKind(kind)) throw new ActionError('This kind has no live preview.');
    if (!z.uuid().safeParse(key).success) throw new ActionError('This item has no valid id.');
    const secret = process.env.LIVE_PREVIEW_SECRET ?? '';
    if (secret.length < MIN_SECRET_LENGTH)
      throw new ActionError('Live preview is not set up: LIVE_PREVIEW_SECRET is missing.');
    const exp = Math.floor(Date.now() / 1000) + LIVE_PREVIEW_TTL_SECONDS;
    const token = await signPreviewSession(secret, { kind, key, sub: user.id, exp });
    return { token, expiresAt: exp * 1000 };
  });
}
