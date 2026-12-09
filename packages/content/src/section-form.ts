import { z } from 'zod';
import { blockRegistry, upgradeLeadForm, type BlockType } from './blocks';
import {
  CUSTOM_SECTION_FIELDS,
  ELEMENT_COMMON_FIELDS,
  ELEMENT_TYPES,
  ELEMENTS,
  ROW_FIELDS,
  ROW_LAYOUT_KEYS,
  ROW_LAYOUTS,
  type ElementType,
  type RowLayout
} from './custom';
import { emptyItem, fromRow, schemaFor, toRow, type FieldDef } from './fields';

/*
 * A section's admin form: its form-shaped values (what the inputs hold), the rules they must
 * meet, and the conversions to and from the stored shape. Ordinary blocks are flat field lists
 * (fields.ts); a custom section is a tree of rows, columns and elements of different types, so
 * it converts each element through its own fields. The admin's loader, page builder and save
 * action all use these, so they can never disagree.
 */

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : []);

/** An element type's form fields: its own, then where it sits. */
export function elementFields(type: ElementType): FieldDef[] {
  return [...ELEMENTS[type].fields, ...ELEMENT_COMMON_FIELDS];
}

const isElementType = (value: unknown): value is ElementType =>
  typeof value === 'string' && (ELEMENT_TYPES as readonly string[]).includes(value);
const isLayout = (value: unknown): value is RowLayout =>
  typeof value === 'string' && Object.hasOwn(ROW_LAYOUTS, value);

// ── Custom section: stored ⇄ form ─────────────────────────────────────────

function elementFromRow(stored: Row): Row | null {
  if (!isElementType(stored.type)) return null;
  return {
    type: stored.type,
    id: String(stored.id ?? crypto.randomUUID()),
    ...fromRow(elementFields(stored.type), stored)
  };
}

function elementToRow(form: Row): Row {
  const type = form.type as ElementType;
  return { type, id: form.id, ...toRow(elementFields(type), form) };
}

/** Stored custom section data → form values (unknown element types are dropped). */
export function customFromRow(stored: unknown): Row {
  const data = isRow(stored) ? stored : {};
  return {
    ...fromRow(CUSTOM_SECTION_FIELDS, data),
    rows: list(data.rows).map((row) => {
      const layout: RowLayout = isLayout(row.layout) ? row.layout : '1';
      return {
        id: String(row.id ?? crypto.randomUUID()),
        layout,
        ...fromRow(ROW_FIELDS, row),
        columns: list(row.columns).map((column) => ({
          id: String(column.id ?? crypto.randomUUID()),
          elements: list(column.elements)
            .map(elementFromRow)
            .filter((el): el is Row => el !== null)
        }))
      };
    })
  };
}

/** Custom section form values → the stored shape (then checked by customBlockSchema). */
export function customToRow(form: unknown): Row {
  const data = isRow(form) ? form : {};
  return {
    ...toRow(CUSTOM_SECTION_FIELDS, data),
    rows: list(data.rows).map((row) => ({
      id: row.id,
      layout: row.layout,
      ...toRow(ROW_FIELDS, row),
      columns: list(row.columns).map((column) => ({
        id: column.id,
        elements: list(column.elements).map(elementToRow)
      }))
    }))
  };
}

// ── Form rules ────────────────────────────────────────────────────────────

const elementFormSchema = z.discriminatedUnion(
  'type',
  ELEMENT_TYPES.map((type) =>
    schemaFor(elementFields(type)).extend({ type: z.literal(type), id: z.uuid() })
  ) as unknown as [z.ZodObject, ...z.ZodObject[]]
);

const rowFormSchema = schemaFor(ROW_FIELDS).extend({
  id: z.uuid(),
  layout: z.enum(ROW_LAYOUT_KEYS, 'Choose a row layout'),
  columns: z.array(z.object({ id: z.uuid(), elements: z.array(elementFormSchema) }))
});

/** The rules a custom section's form values meet before they are converted. */
export const customFormSchema = schemaFor(CUSTOM_SECTION_FIELDS).extend({
  rows: z.array(rowFormSchema)
});

// ── Any block ─────────────────────────────────────────────────────────────

export interface BlockForm {
  /** The form-level rules. */
  schema: z.ZodType;
  /** Stored data → form values. */
  fromRow: (stored: unknown) => Row;
  /** Form values → stored data (then checked by the block's schema). */
  toRow: (form: Row) => Row;
  /** Form values for a new section of this type. */
  empty: () => Row;
}

const forms = new Map<BlockType, BlockForm>();

/** The admin form of a block type. */
export function sectionForm(type: BlockType): BlockForm {
  let form = forms.get(type);
  if (form) return form;
  const fields = blockRegistry[type].fields;
  form =
    type === 'custom'
      ? {
          schema: customFormSchema,
          fromRow: customFromRow,
          toRow: customToRow,
          empty: () => ({ ...emptyItem(CUSTOM_SECTION_FIELDS), rows: [] })
        }
      : {
          schema: schemaFor(fields),
          // A lead form stored with one quote opens with it in the quote list.
          fromRow: (stored) =>
            fromRow(fields, type === 'lead_form' ? upgradeLeadForm(stored) : stored),
          toRow: (value) => toRow(fields, value),
          empty: () => emptyItem(fields)
        };
  forms.set(type, form);
  return form;
}

// ── Copies ────────────────────────────────────────────────────────────────

/**
 * A stored section copied with new ids (its own and, for a custom section, every row, column and
 * element's), to add a template to a page as an independent section.
 */
export function copySection<T extends { id: string; type: string; data: unknown }>(section: T): T {
  const copy = structuredClone(section);
  copy.id = crypto.randomUUID();
  if (copy.type === 'custom' && isRow(copy.data)) {
    for (const row of list(copy.data.rows)) {
      row.id = crypto.randomUUID();
      for (const column of list(row.columns)) {
        column.id = crypto.randomUUID();
        for (const el of list(column.elements)) el.id = crypto.randomUUID();
      }
    }
  }
  return copy;
}

// ── New parts for the builder ─────────────────────────────────────────────

/** Form values for a new element of a type, with a fresh id. */
export function newElement(type: ElementType): Row {
  return { type, id: crypto.randomUUID(), ...emptyItem(elementFields(type)) };
}

/** Form values for a new row of a layout: its columns empty. */
export function newRow(layout: RowLayout): Row {
  return {
    id: crypto.randomUUID(),
    layout,
    ...emptyItem(ROW_FIELDS),
    columns: Array.from({ length: ROW_LAYOUTS[layout] }, () => ({
      id: crypto.randomUUID(),
      elements: []
    }))
  };
}
