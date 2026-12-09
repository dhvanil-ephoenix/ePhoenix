import { blockRegistry, isBlockType, sectionForm, type BlockType } from '@ephoenix/content';
import { ActionError } from '@/lib/action-result';
import { defOf, type EditableKind } from '@/features/publishing/entities';

/*
 * Pure edits to one section of a sectioned item (EDITABLE[kind].sections: pages, services,
 * industries, case studies, section templates), so an AI agent can change a section without
 * resending the whole page. Input and output are STORED payloads ({…, sections: [{id, type,
 * hidden, data}]}); the input is never mutated. Only the structure is guarded here: the full
 * payload is validated later against the stored schema, and again in the database.
 */

type Row = Record<string, unknown>;

export type StoredSection = { id: string; type: BlockType; hidden: boolean; data: Row };
export type SectionedPayload = Row & { sections: StoredSection[] };

/** The section builder's limit (page-builder.tsx). */
export const MAX_SECTIONS = 40;

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** "page", "service", "case study", "template". */
function noun(kind: EditableKind): string {
  return defOf(kind).singular ?? 'item';
}

function assertSectioned(kind: EditableKind): void {
  if (!defOf(kind).sections) {
    throw new ActionError(`A ${noun(kind)} has no sections; edit its fields instead.`);
  }
}

/** A copy of the payload with a checked sections list. */
function read(payload: unknown, kind: EditableKind): SectionedPayload {
  assertSectioned(kind);
  if (!isRow(payload)) throw new ActionError(`The ${noun(kind)} is not an object.`);
  const copy = structuredClone(payload);
  const raw = copy.sections ?? [];
  if (!Array.isArray(raw)) throw new ActionError(`The ${noun(kind)}'s sections are not a list.`);
  const sections = raw.map((s, i): StoredSection => {
    if (
      !isRow(s) ||
      typeof s.id !== 'string' ||
      typeof s.type !== 'string' ||
      !isBlockType(s.type)
    ) {
      throw new ActionError(
        `Section ${i + 1} of the ${noun(kind)} is malformed (it needs an id and a known type).`
      );
    }
    return { id: s.id, type: s.type, hidden: s.hidden === true, data: isRow(s.data) ? s.data : {} };
  });
  return { ...copy, sections };
}

/** "hero (id …), faq (id …)" or "none". */
function listing(sections: StoredSection[]): string {
  return sections.length ? sections.map((s) => `${s.type} (id ${s.id})`).join(', ') : 'none';
}

function indexOf(item: SectionedPayload, sectionId: string, kind: EditableKind): number {
  const at = item.sections.findIndex((s) => s.id === sectionId);
  if (at < 0) {
    throw new ActionError(
      `No section with id ${sectionId} on this ${noun(kind)}. Sections: ${listing(item.sections)}.`
    );
  }
  return at;
}

function assertIndex(index: number, max: number, what: string): void {
  if (!Number.isInteger(index) || index < 0 || index > max) {
    throw new ActionError(`${what} must be a whole number from 0 to ${max}; got ${index}.`);
  }
}

function assertData(value: unknown, what: string): asserts value is Row {
  if (!isRow(value)) throw new ActionError(`${what} must be an object of the block's fields.`);
}

/** A shared section must name its template. */
function assertSharedTemplate(type: BlockType, data: Row): void {
  if (
    type === 'shared_section' &&
    (typeof data.templateId !== 'string' || !data.templateId.trim())
  ) {
    throw new ActionError(
      'A shared_section needs data.templateId: the id of a published section template.'
    );
  }
}

/** The stored data of a new, empty section: the builder's empty form, converted to the stored shape. */
export function emptySectionData(type: BlockType): Row {
  const form = sectionForm(type);
  return form.toRow(form.empty());
}

/** The value itself when it is a non-empty string, otherwise a new uuid. */
const idOr = (value: unknown): string =>
  typeof value === 'string' && value ? value : crypto.randomUUID();

/**
 * A copy of a stored payload in which every section, and every row, column and element of a
 * custom section, has an id: missing or empty ones get a new uuid, as add_section gives. Anything
 * that is not shaped like a section is left for validation to report.
 */
export function withSectionIds(payload: Row): Row {
  if (!Array.isArray(payload.sections)) return payload;
  const copy = structuredClone(payload);
  for (const section of copy.sections as unknown[]) {
    if (!isRow(section)) continue;
    section.id = idOr(section.id);
    if (section.type !== 'custom' || !isRow(section.data) || !Array.isArray(section.data.rows)) {
      continue;
    }
    for (const row of section.data.rows) {
      if (!isRow(row)) continue;
      row.id = idOr(row.id);
      for (const column of Array.isArray(row.columns) ? row.columns : []) {
        if (!isRow(column)) continue;
        column.id = idOr(column.id);
        for (const element of Array.isArray(column.elements) ? column.elements : []) {
          if (isRow(element)) element.id = idOr(element.id);
        }
      }
    }
  }
  return copy;
}

/** The section with this id, or an error listing the sections there are. */
export function findSection(
  payload: unknown,
  sectionId: string,
  kind: EditableKind
): StoredSection {
  const item = read(payload, kind);
  return item.sections[indexOf(item, sectionId, kind)]!;
}

/**
 * Adds a section (at `position`, default the end). `data` is merged over the block's empty stored
 * data, so only the fields that matter need sending.
 */
export function addSection(
  payload: unknown,
  opts: { type: string; data?: unknown; position?: number },
  kind: EditableKind
): { payload: SectionedPayload; sectionId: string } {
  const item = read(payload, kind);
  if (!isBlockType(opts.type)) {
    throw new ActionError(
      `Unknown section type "${opts.type}". Types: ${Object.keys(blockRegistry).join(', ')}.`
    );
  }
  const type = opts.type;
  if (kind === 'section_template') {
    if (type === 'shared_section') {
      throw new ActionError('A template cannot hold a shared_section; add the section itself.');
    }
    if (item.sections.length >= 1) {
      throw new ActionError(
        `A template holds exactly one section, and this one already has ${listing(item.sections)}. Update that section instead.`
      );
    }
  }
  if (item.sections.length >= MAX_SECTIONS) {
    throw new ActionError(
      `A ${noun(kind)} holds at most ${MAX_SECTIONS} sections; remove one first.`
    );
  }
  if (opts.data !== undefined) assertData(opts.data, 'data');
  const data = { ...emptySectionData(type), ...(opts.data ? structuredClone(opts.data) : {}) };
  assertSharedTemplate(type, data);

  const position = opts.position ?? item.sections.length;
  assertIndex(position, item.sections.length, 'position');

  const sectionId = crypto.randomUUID();
  const sections = [...item.sections];
  sections.splice(position, 0, { id: sectionId, type, hidden: false, data });
  return { payload: { ...item, sections }, sectionId };
}

/**
 * Changes one section: `data` is merged shallowly into its data, `replaceData` replaces it (send
 * at most one of the two), and `hidden` shows or hides it.
 */
export function updateSection(
  payload: unknown,
  sectionId: string,
  patch: { data?: unknown; replaceData?: unknown; hidden?: boolean },
  kind: EditableKind
): SectionedPayload {
  const item = read(payload, kind);
  const at = indexOf(item, sectionId, kind);
  if (patch.data !== undefined && patch.replaceData !== undefined) {
    throw new ActionError(
      'Send either data (merged into the section) or replaceData (replaces it), not both.'
    );
  }
  if (patch.data === undefined && patch.replaceData === undefined && patch.hidden === undefined) {
    throw new ActionError('Nothing to change: send data, replaceData or hidden.');
  }
  if (patch.hidden !== undefined && typeof patch.hidden !== 'boolean') {
    throw new ActionError('hidden must be true or false.');
  }

  const section = item.sections[at]!;
  let data = section.data;
  if (patch.data !== undefined) {
    assertData(patch.data, 'data');
    data = { ...data, ...structuredClone(patch.data) };
  } else if (patch.replaceData !== undefined) {
    assertData(patch.replaceData, 'replaceData');
    data = structuredClone(patch.replaceData);
  }
  assertSharedTemplate(section.type, data);

  const sections = [...item.sections];
  sections[at] = { ...section, data, hidden: patch.hidden ?? section.hidden };
  return { ...item, sections };
}

/** Moves a section to `toIndex` (0 is the top). Out-of-range indexes are refused, not clamped. */
export function moveSection(
  payload: unknown,
  sectionId: string,
  toIndex: number,
  kind: EditableKind
): SectionedPayload {
  const item = read(payload, kind);
  const from = indexOf(item, sectionId, kind);
  assertIndex(toIndex, item.sections.length - 1, 'to_index');
  const sections = [...item.sections];
  const [moved] = sections.splice(from, 1);
  sections.splice(toIndex, 0, moved!);
  return { ...item, sections };
}

/** Removes a section. A template's one section can't be removed. */
export function removeSection(
  payload: unknown,
  sectionId: string,
  kind: EditableKind
): SectionedPayload {
  const item = read(payload, kind);
  const at = indexOf(item, sectionId, kind);
  if (kind === 'section_template') {
    throw new ActionError(
      'A template holds exactly one section; update it, or delete the template instead.'
    );
  }
  return { ...item, sections: item.sections.filter((_, i) => i !== at) };
}
