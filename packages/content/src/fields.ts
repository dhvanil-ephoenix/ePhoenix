import { z } from 'zod';
import { hrefSchema } from './href';
import { emptyRichText, richTextSchema } from './richtext';

/**
 * Field descriptors: one definition drives the admin form (the renderer in
 * apps/admin), validation (schemaFor) and the mapping to and from stored
 * JSON (fromRow / toRow), so forms are declared as data instead of being
 * written by hand. Validation runs the same in the browser and on the
 * server.
 */
interface Base {
  name: string;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  /** Render at half width on wide screens. */
  half?: boolean;
  /** Value for a new row (otherwise '', false, [], null…). */
  default?: unknown;
}

export type FieldDef =
  | (Base & { type: 'text'; format?: 'email' | 'phone'; max?: number })
  | (Base & { type: 'textarea'; max?: number })
  /** An internal path or an https:// URL (hrefSchema). */
  | (Base & { type: 'href' })
  | (Base & { type: 'number'; min?: number; max?: number; integer?: boolean })
  /** `numeric` stores the chosen value as a number (e.g. columns 2 | 3 | 4). */
  | (Base & {
      type: 'select';
      options: { value: string; label: string }[];
      numeric?: boolean;
      /** An optional select's empty choice, e.g. "Default (as designed)"; the admin offers it first. */
      emptyLabel?: string;
      /** Stored values that mean the empty choice (a block's first layout is "as designed"). */
      emptyValues?: string[];
      /** How the admin shows it: a dropdown (default) or a row of buttons for a few short choices. */
      display?: 'dropdown' | 'segmented';
    })
  | (Base & { type: 'toggle' })
  /** A list of short strings. */
  | (Base & { type: 'tags'; max?: number; maxItems?: number })
  /** #rrggbb colour. */
  | (Base & { type: 'color' })
  /** The id (uuid) of a row in public.media, or null. */
  /** A media library id: an image unless `accept` says video. */
  | (Base & { type: 'media'; accept?: 'image' | 'video' })
  /** Lexical rich text (richTextSchema). */
  | (Base & { type: 'richtext' })
  /** Ordered ids (uuid[]) of rows in a shared collection. */
  | (Base & {
      type: 'refs';
      collection: RefCollection;
      minItems?: number;
      maxItems?: number;
      /** Shown under the picker when empty, e.g. "Empty shows every client". */
      emptyHint?: string;
    })
  /** One row of a collection (uuid), or null when optional. */
  | (Base & { type: 'ref'; collection: RefCollection; emptyLabel?: string })
  /** A calendar date, stored as YYYY-MM-DD. */
  | (Base & { type: 'date' })
  /** Repeater: an array of objects. */
  | (Base & {
      type: 'list';
      fields: FieldDef[];
      itemLabel?: string;
      minItems?: number;
      maxItems?: number;
    })
  /** A nested object. `nullable` adds an on/off switch; off stores null. */
  | (Base & { type: 'group'; fields: FieldDef[]; nullable?: boolean });

export type FieldType = FieldDef['type'];

/** Collections a `refs` field can point at. */
export type RefCollection =
  | 'clients'
  | 'stats'
  | 'testimonials'
  | 'faqs'
  | 'team'
  | 'case_studies'
  | 'services'
  | 'industries'
  | 'tags'
  | 'authors'
  | 'service_categories'
  | 'section_templates';

type Row = Record<string, unknown>;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

function textSchema(f: Extract<FieldDef, { type: 'text' | 'textarea' }>): z.ZodType {
  let base = z.string().trim();
  if (f.max !== undefined)
    base = base.max(f.max, `${f.label} must be ${f.max} characters or fewer`);
  const required = f.required ? base.min(1, `${f.label} is required`) : base;
  if (f.type === 'text' && f.format === 'email') {
    return required.refine(
      (v) => v === '' || z.email().safeParse(v).success,
      'Enter a valid email address'
    );
  }
  if (f.type === 'text' && f.format === 'phone') {
    return required.refine(
      (v) => v === '' || PHONE.test(v),
      'Enter a phone number (digits, spaces, + and - only)'
    );
  }
  return required;
}

function numberSchema(f: Extract<FieldDef, { type: 'number' }>): z.ZodType {
  let n = z.number({ error: `${f.label} is required` });
  if (f.integer) n = n.int('Enter a whole number');
  if (f.min !== undefined) n = n.min(f.min, `${f.label} must be ${f.min} or more`);
  if (f.max !== undefined) n = n.max(f.max, `${f.label} must be ${f.max} or less`);
  return f.required ? n : n.nullable();
}

function fieldSchema(f: FieldDef): z.ZodType {
  switch (f.type) {
    case 'text':
    case 'textarea':
      return textSchema(f);
    case 'href':
      return f.required ? hrefSchema : z.union([hrefSchema, z.literal('')]);
    case 'number':
      return numberSchema(f);
    case 'select': {
      const values = f.options.map((o) => o.value);
      const allowed = z.string().refine((v) => values.includes(v), `Choose a valid ${f.label}`);
      return f.required ? allowed : z.union([allowed, z.literal('')]);
    }
    case 'toggle':
      return z.boolean();
    case 'tags': {
      let item = z.string().trim().min(1);
      if (f.max !== undefined) item = item.max(f.max);
      const list = z.array(item);
      return f.maxItems === undefined
        ? list
        : list.max(f.maxItems, `${f.label} holds at most ${f.maxItems} entries`);
    }
    case 'color': {
      const hex = z.string().regex(HEX_COLOR, `${f.label} must be a #rrggbb colour`);
      return f.required ? hex : z.union([hex, z.literal('')]);
    }
    case 'media':
      return f.required ? z.uuid(`Choose ${f.label}`) : z.uuid().nullable();
    case 'richtext':
      return richTextSchema;
    case 'ref':
      return f.required
        ? z.uuid(`Choose ${f.label}`)
        : z.union([z.uuid(), z.literal(''), z.null()]);
    case 'date': {
      const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${f.label} must be a date`);
      return f.required ? date : z.union([date, z.literal('')]);
    }
    case 'refs':
      return countRule(z.array(z.uuid()), f);
    case 'list':
      return countRule(z.array(schemaFor(f.fields)), f);
    case 'group': {
      if (f.nullable) return schemaFor(f.fields).nullable();
      // A group added after a form's values were made (a section's Design group) counts as empty.
      return z.preprocess((v) => (v === undefined ? emptyItem(f.fields) : v), schemaFor(f.fields));
    }
  }
}

function countRule<T extends z.ZodArray>(
  list: T,
  f: { label: string; minItems?: number; maxItems?: number }
): z.ZodType {
  let out: z.ZodArray = list;
  if (f.minItems !== undefined) {
    out = out.min(
      f.minItems,
      `${f.label} needs at least ${f.minItems} ${f.minItems === 1 ? 'entry' : 'entries'}`
    );
  }
  if (f.maxItems !== undefined)
    out = out.max(f.maxItems, `${f.label} holds at most ${f.maxItems} entries`);
  return out;
}

/** Zod validation for a form built from `fields` (form-shaped values). */
export function schemaFor(fields: FieldDef[]) {
  return z.object(Object.fromEntries(fields.map((f) => [f.name, fieldSchema(f)])));
}

function emptyValue(f: FieldDef): unknown {
  if (f.default !== undefined) return f.default;
  switch (f.type) {
    case 'number':
    case 'media':
    case 'ref':
      return null;
    case 'toggle':
      return false;
    case 'tags':
    case 'list':
    case 'refs':
      return [];
    case 'richtext':
      return emptyRichText();
    case 'group':
      return f.nullable ? null : emptyItem(f.fields);
    default:
      return '';
  }
}

/** A blank list item or new value, used by "Add item" and new forms. */
export function emptyItem(fields: FieldDef[]): Row {
  return Object.fromEntries(fields.map((f) => [f.name, emptyValue(f)]));
}

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Stored JSON → form values: fills defaults, never leaves undefined. */
export function fromRow(fields: FieldDef[], row: unknown): Row {
  const source = isRow(row) ? row : {};
  return Object.fromEntries(
    fields.map((f) => {
      const raw = source[f.name];
      if (raw === null || raw === undefined) return [f.name, emptyValue(f)];
      switch (f.type) {
        case 'list':
          return [f.name, Array.isArray(raw) ? raw.map((item) => fromRow(f.fields, item)) : []];
        case 'group':
          return [f.name, fromRow(f.fields, raw)];
        case 'tags':
        case 'refs':
          return [f.name, Array.isArray(raw) ? raw.filter((v) => typeof v === 'string') : []];
        case 'select':
          return [f.name, f.emptyValues?.includes(String(raw)) ? '' : String(raw)];
        case 'date':
          return [f.name, String(raw).slice(0, 10)];
        case 'number':
          return [f.name, Number(raw)];
        case 'toggle':
          return [f.name, raw === true];
        default:
          return [f.name, raw];
      }
    })
  );
}

/**
 * Form values → stored JSON. Empty optional strings are dropped for
 * optional `href` fields (so `href?: Href` stays absent) and become null
 * elsewhere; nullable groups stay null.
 */
export function toRow(fields: FieldDef[], value: Row): Row {
  const out: Row = {};
  for (const f of fields) {
    const v = value[f.name];
    if (f.type === 'list') {
      out[f.name] = (Array.isArray(v) ? v : []).map((item) =>
        toRow(f.fields, isRow(item) ? item : {})
      );
    } else if (f.type === 'group') {
      out[f.name] = f.nullable && !isRow(v) ? null : toRow(f.fields, isRow(v) ? v : {});
    } else if (f.type === 'ref') {
      out[f.name] = typeof v === 'string' && v !== '' ? v : null;
    } else if (f.type === 'select' && f.numeric) {
      out[f.name] = typeof v === 'string' && v !== '' ? Number(v) : null;
    } else if (typeof v === 'string' && v.trim() === '' && !f.required) {
      if (f.type !== 'href') out[f.name] = null;
    } else if (typeof v === 'string') {
      out[f.name] = v.trim();
    } else {
      out[f.name] = v ?? null;
    }
  }
  return out;
}

/** Looks a field up by name (top level only). */
export function fieldsFor(fields: FieldDef[], names: string[]): FieldDef[] {
  return fields.filter((f) => names.includes(f.name));
}
