import { sectionSchema, sectionTemplateSchema, type Section } from '@ephoenix/content';
import { createPublicClient } from '@ephoenix/db/public';
import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';
import type { PageSection } from '@/components/blocks/sections';
import { currentDrafts } from './preview';

const uuid = z.uuid();

/** Published templates by id (cached; a template publish drops the 'section-templates' tag). */
async function loadTemplatesLive(
  ids: readonly string[]
): Promise<{ id: string; sections: unknown }[]> {
  'use cache';
  cacheTag('section-templates', 'media');
  cacheLife('max');
  if (!ids.length) return [];
  const { data, error } = await createPublicClient()
    .from('section_templates')
    .select('id, sections')
    .in('id', [...ids]);
  if (error) throw error;
  return data ?? [];
}

/**
 * The section each template holds, by template id: the published one, or in a draft preview the
 * template's open draft. Templates that are missing or no longer valid are left out.
 */
export async function loadTemplateSections(ids: readonly string[]): Promise<Map<string, Section>> {
  const wanted = [...new Set(ids.filter((id) => uuid.safeParse(id).success))].sort();
  const out = new Map<string, Section>();
  for (const row of await loadTemplatesLive(wanted)) {
    const section = sectionSchema.safeParse(Array.isArray(row.sections) ? row.sections[0] : null);
    if (section.success) out.set(row.id, section.data);
  }
  for (const draft of await currentDrafts()) {
    if (draft.entity_type !== 'section_template' || !wanted.includes(draft.entity_key)) continue;
    const parsed = sectionTemplateSchema.safeParse(draft.payload);
    const section = parsed.success ? parsed.data.sections[0] : undefined;
    if (section) out.set(draft.entity_key, section);
  }
  return out;
}

/**
 * A page's sections with each shared section replaced by its template's section (keeping the
 * shared section's id, so headings and anchors stay stable). A shared section whose template is
 * gone shows nothing.
 */
export async function resolveSharedSections(
  sections: readonly PageSection[]
): Promise<PageSection[]> {
  const ids = sections.flatMap((section) =>
    section.type === 'shared_section' ? [section.data.templateId] : []
  );
  if (!ids.length) return [...sections];
  const templates = await loadTemplateSections(ids);
  return sections.flatMap((section): PageSection[] => {
    if (section.type !== 'shared_section') return [section];
    const template = templates.get(section.data.templateId);
    return template && !template.hidden ? [{ ...template, id: section.id } as PageSection] : [];
  });
}
