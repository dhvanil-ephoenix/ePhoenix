'use server';

import { randomUUID } from 'node:crypto';
import { pagePathSchema } from '@ephoenix/content';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';

const createSchema = z.object({
  path: pagePathSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(120, 'Title must be 120 characters or fewer')
});

export interface TemplateChoice {
  id: string;
  name: string;
  /** The template's section as stored. */
  section: { id: string; type: string; hidden: boolean; data: unknown };
}

/** Published section templates (name order), each with its one section. */
export async function listSectionTemplates(): Promise<ActionResult<TemplateChoice[]>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('section_templates')
      .select('id, name, sections')
      .order('name')
      .limit(200);
    if (error) throw error;
    return data.flatMap((row) => {
      const section = Array.isArray(row.sections) ? row.sections[0] : null;
      return section && typeof section === 'object'
        ? [{ id: row.id, name: row.name, section: section as TemplateChoice['section'] }]
        : [];
    });
  });
}

/** Creates a new page as a draft (no sections yet) and returns its id. */
export async function createPage(input: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid page.');
    const { path, title } = parsed.data;
    const { supabase } = await requireAdmin();

    const [{ data: live }, { data: drafts }] = await Promise.all([
      supabase.from('pages').select('id').eq('path', path).maybeSingle(),
      supabase
        .from('publish_queue')
        .select('entity_key')
        .eq('entity_type', 'page')
        .in('status', ['draft', 'scheduled'])
        .eq('payload->>path', path)
        .limit(1)
    ]);
    if (live || drafts?.length) throw new ActionError(`A page at ${path} already exists.`);

    const id = randomUUID();
    const { error } = await supabase.rpc('save_draft', {
      p_entity_type: 'page',
      p_entity_key: id,
      p_payload: {
        path,
        title,
        seo: { title: null, description: null, og_image_media_id: null, noindex: false },
        sections: []
      },
      p_action: 'upsert',
      p_label: `Page: ${title}`
    });
    if (error) throw error;
    revalidatePath('/dashboard/pages');
    return id;
  });
}
