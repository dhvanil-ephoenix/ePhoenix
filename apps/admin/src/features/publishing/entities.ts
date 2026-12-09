import {
  blockRegistry,
  sectionForm,
  catalog,
  catalogPath,
  type CatalogType,
  collectionCommonFields,
  collections,
  footerFields,
  footerSchema,
  headerNavFields,
  headerNavSchema,
  isBlockType,
  pageDraftSchema,
  type CollectionType
} from '@ephoenix/content';
import { schemaFor, toRow, type FieldDef } from '@ephoenix/content/fields';
import { SITE_SETTINGS_KEY, siteSettingsDraftSchema, type EntityType } from '@ephoenix/db';
import { z } from 'zod';
import { pageMetaFields } from '@/features/pages/fields';
import { settingsFields } from '@/features/settings/fields';

export interface EditableDef {
  entityType: EntityType;
  /** Fixed key of a singleton; null when each row is keyed by its uuid. */
  entityKey: string | null;
  /** Shown in the Publishing queue and history. */
  label: string;
  /** Admin screen (a list for keyed kinds). */
  href: string;
  fields: FieldDef[];
  /** The stored payload's schema (the authority, checked on the server). */
  schema: z.ZodType;
  /** Field whose value names a row in the queue ("FAQ: Do you sign NDAs?"). */
  titleField?: string;
  singular?: string;
  /** Edited with the section builder (pages, services, industries, case studies). */
  sections?: boolean;
  /** Public path of a saved value, for the preview and the SEO tools. */
  pathOf?: (payload: Record<string, unknown>) => string | null;
}

/** The keys of a zod object schema ({} for anything else). */
function shapeOf(schema: z.ZodType): Record<string, unknown> {
  return schema instanceof z.ZodObject ? schema.shape : {};
}

const collectionEntries = Object.fromEntries(
  (Object.keys(collections) as CollectionType[]).map((type) => {
    const def = collections[type];
    return [
      type,
      {
        entityType: type,
        entityKey: null,
        label: def.label,
        href: `/dashboard/content/${type}`,
        // Only the shared fields its stored schema has (authors have no sort order).
        fields: [
          ...def.fields,
          ...collectionCommonFields.filter((field) => field.name in shapeOf(def.schema))
        ],
        schema: def.schema,
        titleField: def.titleField,
        singular: def.singular
      } satisfies EditableDef
    ];
  })
) as unknown as Record<CollectionType, EditableDef>;

const catalogEntries = Object.fromEntries(
  (Object.keys(catalog) as CatalogType[]).map((type) => {
    const def = catalog[type];
    return [
      type,
      {
        entityType: type,
        entityKey: null,
        label: def.label,
        href: `/dashboard/catalog/${type}`,
        fields: def.fields,
        schema: def.schema,
        titleField: def.titleField,
        singular: def.singular,
        sections: def.sections,
        pathOf: (payload: Record<string, unknown>) =>
          typeof payload.slug === 'string' && payload.slug ? catalogPath(type, payload.slug) : null
      } satisfies EditableDef
    ];
  })
) as unknown as Record<CatalogType, EditableDef>;

/**
 * Everything editable through the publishing queue. Shared by the client
 * forms and the server actions, so both validate the same way.
 */
export const EDITABLE = {
  site_settings: {
    entityType: 'site_settings',
    entityKey: SITE_SETTINGS_KEY,
    label: 'Site settings',
    href: '/dashboard/settings',
    fields: settingsFields,
    schema: siteSettingsDraftSchema
  },
  header_nav: {
    entityType: 'global',
    entityKey: 'header_nav',
    label: 'Header navigation',
    href: '/dashboard/navigation',
    fields: headerNavFields,
    schema: headerNavSchema
  },
  footer: {
    entityType: 'global',
    entityKey: 'footer',
    label: 'Footer',
    href: '/dashboard/footer',
    fields: footerFields,
    schema: footerSchema
  },
  page: {
    entityType: 'page',
    entityKey: null,
    label: 'Pages',
    href: '/dashboard/pages',
    fields: pageMetaFields,
    schema: pageDraftSchema,
    titleField: 'title',
    singular: 'page',
    sections: true,
    pathOf: (payload: Record<string, unknown>) =>
      typeof payload.path === 'string' ? payload.path : null
  },
  ...collectionEntries,
  ...catalogEntries
} satisfies Record<string, EditableDef>;

export type EditableKind = keyof typeof EDITABLE;
export const EDITABLE_KINDS = Object.keys(EDITABLE) as EditableKind[];

export const isEditableKind = (value: string): value is EditableKind =>
  Object.hasOwn(EDITABLE, value);

export const isKeyed = (kind: EditableKind) => EDITABLE[kind].entityKey === null;

/** The queue key for an entity: the singleton key, or a validated row uuid. */
export function entityKeyFor(kind: EditableKind, key?: string | null): string | null {
  const fixed = EDITABLE[kind].entityKey;
  if (fixed !== null) return fixed;
  return z.uuid().safeParse(key).success ? (key as string) : null;
}

/** The editable kind behind a queue row, for "Edit" links. */
export function kindOf(entityType: string, entityKey: string): EditableKind | null {
  return (
    EDITABLE_KINDS.find(
      (kind) =>
        EDITABLE[kind].entityType === entityType &&
        (EDITABLE[kind].entityKey === null || EDITABLE[kind].entityKey === entityKey)
    ) ?? null
  );
}

/** The definition of a kind, typed loosely for generic screens. */
export const defOf = (kind: EditableKind): EditableDef => EDITABLE[kind];

/** Public path of a value of `kind`, or null. */
export function publicPathOf(kind: EditableKind, payload: unknown): string | null {
  const def: EditableDef = EDITABLE[kind];
  return def.pathOf && payload && typeof payload === 'object' ? def.pathOf(payload as Row) : null;
}

/** Admin URL of one entity (edit screen of a keyed row). */
export function editHref(kind: EditableKind, key: string): string {
  return isKeyed(kind) ? `${EDITABLE[kind].href}/${key}` : EDITABLE[kind].href;
}

/** Queue label for a saved value, e.g. "FAQ: Do you sign NDAs?". */
export function labelFor(kind: EditableKind, payload: unknown): string {
  const def: EditableDef = EDITABLE[kind];
  if (!def.titleField || !payload || typeof payload !== 'object') return def.label;
  const title = String((payload as Record<string, unknown>)[def.titleField] ?? '').slice(0, 120);
  const noun = def.singular ? def.singular[0]!.toUpperCase() + def.singular.slice(1) : def.label;
  return title ? `${noun}: ${title}` : def.label;
}

export type BuildResult = { ok: true; payload: unknown } | { ok: false; error: string };

type Row = Record<string, unknown>;

/**
 * Form values → the payload save_draft stores: form rules first
 * (schemaFor), then the stored shape (the entity's schema). Unknown keys are
 * dropped because the payload is rebuilt from the field definitions.
 */
export function buildPayload(kind: EditableKind, value: unknown): BuildResult {
  const def: EditableDef = EDITABLE[kind];
  if (def.sections) return buildSectionedPayload(def, value);
  const form = schemaFor(def.fields).safeParse(value);
  if (!form.success) return { ok: false, error: firstIssue(def.fields, form.error.issues) };
  const parsed = def.schema.safeParse(toRow(def.fields, form.data));
  if (!parsed.success) return { ok: false, error: firstIssue(def.fields, parsed.error.issues) };
  return { ok: true, payload: parsed.data };
}

/** Its own fields, then each section's block form, then the entity schema. */
function buildSectionedPayload(def: EditableDef, value: unknown): BuildResult {
  const row = (value && typeof value === 'object' ? value : {}) as Row;
  const meta = schemaFor(def.fields).safeParse(row);
  if (!meta.success) return { ok: false, error: firstIssue(def.fields, meta.error.issues) };

  const sections: Row[] = [];
  const list = Array.isArray(row.sections) ? (row.sections as Row[]) : [];
  for (const [i, section] of list.entries()) {
    const built = buildSection(section);
    if (!built.ok) {
      return {
        ok: false,
        error: built.label
          ? `Section ${i + 1} (${built.label}): ${built.error}`
          : `Section ${i + 1} ${built.error}`
      };
    }
    sections.push(built.section);
  }

  const parsed = def.schema.safeParse({ ...toRow(def.fields, meta.data), sections });
  if (!parsed.success) return { ok: false, error: firstIssue(def.fields, parsed.error.issues) };
  return { ok: true, payload: parsed.data };
}

export type SectionBuild =
  | { ok: true; section: Row }
  | { ok: false; type: string; label: string | null; error: string };

/**
 * One section's form values → its stored shape (the block's form rules, then its schema), or the
 * first thing to fix. Saving builds every section this way; the live preview builds each on its
 * own, so one unfinished section never holds up the rest.
 */
export function buildSection(section: unknown): SectionBuild {
  const row = (section && typeof section === 'object' ? section : {}) as Row;
  const type = String(row.type ?? '');
  if (!isBlockType(type)) return { ok: false, type, label: null, error: 'has an unknown type.' };
  const def = blockRegistry[type];
  const blockForm = sectionForm(type);
  const form = blockForm.schema.safeParse(row.data);
  if (!form.success)
    return { ok: false, type, label: def.label, error: firstIssue(def.fields, form.error.issues) };
  const data = def.schema.safeParse(blockForm.toRow(form.data as Row));
  if (!data.success)
    return { ok: false, type, label: def.label, error: firstIssue(def.fields, data.error.issues) };
  return { ok: true, section: { id: row.id, type, hidden: row.hidden === true, data: data.data } };
}

/** A rule a value breaks: where (its path in the form's values) and what. */
export interface PayloadIssue {
  path: PropertyKey[];
  message: string;
}

const prefixed = (prefix: PropertyKey[], issues: z.core.$ZodIssue[]): PayloadIssue[] =>
  issues.map((issue) => ({ path: [...prefix, ...issue.path], message: issue.message }));

/**
 * Every rule `buildPayload` checks that the value breaks, each at its path in the form's values
 * (`sections.2.data.highlight`): the item's own fields, then each section's block form and block
 * rules (a highlight that isn't in the headline, two recommended models), then the stored shape.
 * Empty when the value would save. The editors check this before saving, so a rule only the
 * stored shape knows is shown at its field instead of coming back from the server as a sentence.
 */
export function payloadIssues(kind: EditableKind, value: unknown): PayloadIssue[] {
  const def: EditableDef = EDITABLE[kind];
  const row = (value && typeof value === 'object' ? value : {}) as Row;
  const meta = schemaFor(def.fields).safeParse(row);
  const issues: PayloadIssue[] = meta.success ? [] : prefixed([], meta.error.issues);
  if (!def.sections) {
    if (!meta.success) return issues;
    const parsed = def.schema.safeParse(toRow(def.fields, meta.data));
    return parsed.success ? [] : prefixed([], parsed.error.issues);
  }

  const sections: Row[] = [];
  const list = Array.isArray(row.sections) ? (row.sections as Row[]) : [];
  for (const [i, section] of list.entries()) {
    const type = String(section?.type ?? '');
    if (!isBlockType(type)) {
      issues.push({ path: ['sections', i, 'type'], message: 'This section has an unknown type' });
      continue;
    }
    const blockForm = sectionForm(type);
    const form = blockForm.schema.safeParse(section.data);
    if (!form.success) {
      issues.push(...prefixed(['sections', i, 'data'], form.error.issues));
      continue;
    }
    const data = blockRegistry[type].schema.safeParse(blockForm.toRow(form.data as Row));
    if (!data.success) issues.push(...prefixed(['sections', i, 'data'], data.error.issues));
    else sections.push({ id: section.id, type, hidden: section.hidden === true, data: data.data });
  }
  if (issues.length || !meta.success) return issues;

  const parsed = def.schema.safeParse({ ...toRow(def.fields, meta.data), sections });
  return parsed.success ? [] : prefixed([], parsed.error.issues);
}

function firstIssue(fields: FieldDef[], issues: z.core.$ZodIssue[]): string {
  const issue = issues[0];
  if (!issue) return 'Some fields need fixing.';
  const top = fields.find((f) => f.name === issue.path[0]);
  return top && !issue.message.startsWith(top.label)
    ? `${top.label}: ${issue.message}`
    : issue.message;
}
