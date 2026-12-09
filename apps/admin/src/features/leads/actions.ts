'use server';

import { revalidatePath } from 'next/cache';
import { runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import { updateLeadWith } from './core';

/** Status and notes of one lead (update_lead checks the admin role again). */
export async function updateLead(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await updateLeadWith(supabase, input);
    revalidatePath('/dashboard/leads', 'layout');
    return undefined;
  });
}
