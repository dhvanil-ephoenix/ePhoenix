import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { ShellCounts } from '@/types';

/**
 * The sidebar's counts: leads still marked new, and drafts waiting to be published or scheduled.
 * Read with the signed-in client (RLS applies) once per request; the layout renders again after
 * every save (router.refresh / revalidatePath), so they stay current. A failed count shows none.
 */
export const getShellCounts = cache(async (): Promise<ShellCounts> => {
  const supabase = await createClient();
  const [leads, drafts] = await Promise.all([
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    supabase
      .from('publish_queue')
      .select('id', { count: 'exact', head: true })
      .in('status', ['draft', 'scheduled'])
  ]);
  if (leads.error) console.error('Could not count new leads', leads.error);
  if (drafts.error) console.error('Could not count drafts', drafts.error);
  return { leads: leads.count ?? 0, drafts: drafts.count ?? 0 };
});
