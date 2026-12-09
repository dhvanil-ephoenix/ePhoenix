'use server';

import { revalidatePath } from 'next/cache';
import { runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import { deleteRedirectWith, saveRedirectWith } from './redirects';

/** Adds or changes a redirect through the publishing queue and publishes it. */
export async function saveRedirect(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await saveRedirectWith(supabase, input);
    revalidatePath('/dashboard/seo');
    return undefined;
  });
}

/** Removes a redirect (through the queue, so it is in the history). */
export async function deleteRedirect(source: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await deleteRedirectWith(supabase, source);
    revalidatePath('/dashboard/seo');
    return undefined;
  });
}
