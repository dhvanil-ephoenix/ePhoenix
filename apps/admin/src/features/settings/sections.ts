import type { FieldDef } from '@ephoenix/content/fields';

/** The Settings screen's sections, in order, and the top-level fields each holds. */
const SECTIONS = [
  { id: 'general', title: 'General', fields: ['name', 'tagline', 'description', 'lead_recipient'] },
  { id: 'brand', title: 'Brand', fields: ['logo_media_id', 'og_image_media_id', 'theme'] },
  { id: 'contact', title: 'Contact', fields: ['contact', 'socials'] },
  { id: 'search', title: 'Search', fields: ['seo'] },
  { id: 'analytics', title: 'Analytics', fields: ['analytics'] }
] as const;

export interface SettingsSection {
  id: string;
  title: string;
  fields: FieldDef[];
}

/**
 * The settings fields split into the screen's sections. A field no section names goes in a last
 * "More" section, so a new setting always shows up somewhere.
 */
export function settingsSections(fields: readonly FieldDef[]): SettingsSection[] {
  const named = new Set<string>(SECTIONS.flatMap((section) => section.fields));
  const sections: SettingsSection[] = SECTIONS.map((section) => ({
    id: section.id,
    title: section.title,
    fields: section.fields
      .map((name) => fields.find((field) => field.name === name))
      .filter((field): field is FieldDef => field !== undefined)
  }));
  const rest = fields.filter((field) => !named.has(field.name));
  if (rest.length) sections.push({ id: 'more', title: 'More', fields: rest });
  return sections.filter((section) => section.fields.length > 0);
}
