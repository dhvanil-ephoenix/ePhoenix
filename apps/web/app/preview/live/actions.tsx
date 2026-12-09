'use server';

import { pagePathSchema } from '@ephoenix/content';
import {
  MIN_SECRET_LENGTH,
  isLivePreviewKind,
  verifyPreviewSession,
  type LivePreviewDoc,
  type LivePreviewErrorCode
} from '@ephoenix/content/live-preview';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { LivePreviewView } from './view';

export type LivePreviewResult =
  | { ok: true; node: ReactNode }
  | { ok: false; code: LivePreviewErrorCode; error: string };

// The envelope only; every section is validated again on its own before it renders.
const docSchema = z.object({
  title: z.string().max(300),
  path: z.string().max(300),
  sections: z.array(z.unknown()).max(40),
  caseStudy: z.object({ clientName: z.string().max(200).nullable(), facts: z.unknown() }).optional()
});

/**
 * Renders the admin's unsaved page for the live preview frame. Nothing is read from or written to
 * drafts: the sections come in the request, and only the published rows they refer to (images,
 * testimonials, …) are loaded, through the same cached loaders as the live site. The request must
 * carry a session the admin signed for this kind (LIVE_PREVIEW_SECRET, shared by both apps).
 */
export async function renderLivePreview(input: {
  session: unknown;
  kind: unknown;
  doc: unknown;
}): Promise<LivePreviewResult> {
  const secret = process.env.LIVE_PREVIEW_SECRET ?? '';
  if (secret.length < MIN_SECRET_LENGTH) {
    return {
      ok: false,
      code: 'unavailable',
      error: 'Live preview is not set up: LIVE_PREVIEW_SECRET is missing on the website.'
    };
  }
  const verdict = await verifyPreviewSession(secret, input?.session);
  if (!verdict.ok) {
    return verdict.code === 'expired'
      ? { ok: false, code: 'expired', error: 'The preview session expired.' }
      : { ok: false, code: 'denied', error: 'This preview session is not valid.' };
  }
  if (!isLivePreviewKind(input.kind) || input.kind !== verdict.claims.kind) {
    return { ok: false, code: 'denied', error: 'This preview session is for another kind.' };
  }
  const parsed = docSchema.safeParse(input.doc);
  if (!parsed.success) {
    return { ok: false, code: 'invalid', error: 'The preview could not read the page.' };
  }
  const doc: LivePreviewDoc = {
    ...parsed.data,
    // Listings and the home page key on the path; an unfinished one previews as a plain page.
    path: pagePathSchema.safeParse(parsed.data.path).success ? parsed.data.path : '/preview'
  };
  return { ok: true, node: <LivePreviewView kind={input.kind} doc={doc} /> };
}
