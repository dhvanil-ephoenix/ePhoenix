import 'server-only';
import {
  BLOCK_TYPES,
  blockRegistry,
  catalog,
  isCatalogType,
  type BlockType
} from '@ephoenix/content';
import type { FieldDef } from '@ephoenix/content/fields';
import { BLOCK_GUIDE } from '@ephoenix/content/guide';
import { z } from 'zod';
import {
  deleteItem,
  discardDraft,
  latestVersion,
  listItems,
  loadEditable,
  openDraftId,
  previewLink,
  publishDraft,
  resolveTarget,
  saveStoredDraft,
  scheduleDraft,
  unscheduleDraft
} from '@/features/publishing/core';
import {
  EDITABLE,
  EDITABLE_KINDS,
  defOf,
  editHref,
  isKeyed,
  publicPathOf,
  type EditableDef,
  type EditableKind
} from '@/features/publishing/entities';
import type { AgentContext } from '../context';
import { defineTool, requireCapability, ToolError, type McpTool } from '../tool';
import {
  addSection,
  emptySectionData,
  moveSection,
  removeSection,
  updateSection,
  withSectionIds
} from './sections';

/*
 * Content tools: read, draft, preview, publish, schedule, discard and delete anything editable in
 * the admin (EDITABLE), plus section-level edits of pages and other sectioned items. Everything
 * goes through the publishing core, as the admin does; Postgres checks the agent's permissions.
 */

type Row = Record<string, unknown>;

/** Kinds whose edits also need the 'settings' permission. */
const SETTINGS_KINDS: readonly EditableKind[] = ['site_settings', 'header_nav', 'footer'];

const READ = { readOnlyHint: true, idempotentHint: true } as const;

// ── Inputs ──────────────────────────────────────────────────────────────

const kindInput = z
  .enum(EDITABLE_KINDS as [EditableKind, ...EditableKind[]])
  .describe('What kind of item (see list_kinds).');
const keyInput = z
  .uuid()
  .optional()
  .describe('The item id (uuid). Omit it for site_settings, header_nav and footer.');
const changesetInput = z
  .uuid()
  .optional()
  .describe('The open changeset this change belongs to (from begin_changeset).');
/** The largest value of the database's int columns (versions are ints there). */
const MAX_INT = 2147483647;

const expectedVersionInput = z
  .int()
  .min(0)
  .max(MAX_INT)
  .optional()
  .describe(
    'The version you read (get_item). The save is refused if the item changed since, instead of overwriting.'
  );
const sectionIdInput = z.string().min(1).max(100).describe('The section id (from get_item).');
const payloadInput = z
  .record(z.string(), z.unknown())
  .describe('The full stored content of the item, in the shape describe_kind gives.');

// ── Helpers ─────────────────────────────────────────────────────────────

function requireSettingsFor(agent: AgentContext, kind: EditableKind): void {
  if (SETTINGS_KINDS.includes(kind)) requireCapability(agent, 'settings');
}

/** "page", "service", "FAQ"…: the kind's singular noun, or the kind itself. */
function nounOf(kind: EditableKind): string {
  return defOf(kind).singular ?? kind;
}

/** The extra permission an edit of this kind needs, beyond drafts. */
function editPermission(kind: EditableKind): 'settings' | null {
  return SETTINGS_KINDS.includes(kind) ? 'settings' : null;
}

/** True when items of this kind have their own address on the website. */
function hasPublicPages(kind: EditableKind): boolean {
  if (!defOf(kind).pathOf) return false;
  return isCatalogType(kind) ? catalog[kind].pathPrefix !== null : true;
}

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The JSON Schema of a zod schema (input side), or null when it cannot be represented. */
function jsonSchemaOf(schema: z.ZodType): Row | null {
  try {
    return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Row;
  } catch {
    return null;
  }
}

/** The object schema inside a property (itself, the non-null branch of a nullable, or null). */
function objectSchema(schema: unknown): Row | null {
  if (!isRow(schema)) return null;
  if (isRow(schema.properties)) return schema;
  if (Array.isArray(schema.anyOf)) {
    for (const branch of schema.anyOf) {
      const found = objectSchema(branch);
      if (found) return found;
    }
  }
  return null;
}

/** The item schema of an array property (or of the non-null branch of a nullable array). */
function itemSchema(schema: unknown): unknown {
  if (!isRow(schema)) return undefined;
  if (schema.type === 'array') return schema.items;
  if (Array.isArray(schema.anyOf)) {
    for (const branch of schema.anyOf) {
      const items = itemSchema(branch);
      if (items !== undefined) return items;
    }
  }
  return undefined;
}

const isNullable = (schema: unknown): boolean =>
  isRow(schema) &&
  Array.isArray(schema.anyOf) &&
  schema.anyOf.some((b) => isRow(b) && b.type === 'null');

/** A short type name of a JSON Schema property ("string", "array", "string | null", …). */
function schemaType(schema: unknown): string {
  if (!isRow(schema)) return 'any';
  if (typeof schema.type === 'string') return schema.type;
  if (Array.isArray(schema.type)) return schema.type.join(' | ');
  if (Array.isArray(schema.anyOf)) return schema.anyOf.map(schemaType).join(' | ');
  return 'any';
}

/** The allowed values of an enum-like property, or undefined. */
function schemaOptions(schema: unknown): unknown[] | undefined {
  if (!isRow(schema)) return undefined;
  if (Array.isArray(schema.enum)) return schema.enum;
  if ('const' in schema) return [schema.const];
  if (Array.isArray(schema.anyOf)) {
    const values = schema.anyOf.flatMap((b) => schemaOptions(b) ?? []);
    return values.length ? values : undefined;
  }
  return undefined;
}

/** A field definition as plain data for the model; `schema` (its stored shape) has the last word. */
function describeField(field: FieldDef, schema?: unknown, required?: boolean): Row {
  const out: Row = { name: field.name, label: field.label, type: field.type };
  if (required ?? field.required) out.required = true;
  if (field.description) out.description = field.description;
  for (const key of [
    'max',
    'min',
    'maxItems',
    'minItems',
    'collection',
    'format',
    'accept'
  ] as const) {
    if (key in field) {
      const value = (field as unknown as Row)[key];
      if (value !== undefined) out[key] = value;
    }
  }
  if (field.type === 'select') {
    out.options = field.options.map((o) => (field.numeric ? Number(o.value) : o.value));
  }
  if (field.type === 'list') {
    out.fields = describeFields(field.fields, objectSchema(itemSchema(schema)));
  }
  if (field.type === 'group') out.fields = describeFields(field.fields, objectSchema(schema));
  return out;
}

/**
 * The fields of a stored object as the model should fill them. The stored schema is the
 * authority: form fields it lacks are left out, keys it has without a form field are added from
 * the schema, and "required" follows the schema (a field with a default is not required).
 */
function describeFields(fields: FieldDef[], schema: Row | null): Row[] {
  const props = schema && isRow(schema.properties) ? schema.properties : null;
  if (!props) return fields.map((f) => describeField(f));
  const required = new Set(Array.isArray(schema!.required) ? (schema!.required as string[]) : []);
  const described = fields
    .filter((f) => Object.hasOwn(props, f.name))
    .map((f) => describeField(f, props[f.name], required.has(f.name)));
  const named = new Set(fields.map((f) => f.name));
  for (const [name, prop] of Object.entries(props)) {
    if (named.has(name)) continue;
    const options = schemaOptions(prop);
    described.push({
      name,
      label: name,
      type: schemaType(prop),
      ...(required.has(name) ? { required: true } : {}),
      ...(options ? { options } : {}),
      description: 'Not a form field; its exact shape is in the schema.'
    });
  }
  return described;
}

/**
 * Every path the stored schema requires, e.g. "heading", "cta.label", "items[].title". Inside a
 * nullable object (one that may be null) nothing is required, so it is not descended into.
 */
function requiredPaths(schema: unknown, prefix = ''): string[] {
  const obj = objectSchema(schema);
  if (!obj || !isRow(obj.properties)) return [];
  const props = obj.properties;
  const out: string[] = [];
  for (const key of Array.isArray(obj.required) ? (obj.required as string[]) : []) {
    const path = prefix ? `${prefix}.${key}` : key;
    out.push(path);
    const prop = props[key];
    if (isNullable(prop)) continue;
    const items = itemSchema(prop);
    out.push(
      ...(items === undefined ? requiredPaths(prop, path) : requiredPaths(items, `${path}[]`))
    );
  }
  return out;
}

/** Block types a sectioned kind may hold (a template never holds a shared section). */
function blockTypesFor(kind: EditableKind): BlockType[] {
  return kind === 'section_template'
    ? BLOCK_TYPES.filter((t) => t !== 'shared_section')
    : BLOCK_TYPES;
}

/** The open draft's queue id, or an 'invalid' error saying what to do. */
async function requireDraft(
  agent: AgentContext,
  kind: EditableKind,
  key: string,
  nothing: string
): Promise<string> {
  const id = await openDraftId(agent.db, kind, key);
  if (!id) throw new ToolError('invalid', nothing);
  return id;
}

/** The item as an edit starts from it, or not_found. */
async function loadExisting(agent: AgentContext, kind: EditableKind, key: string) {
  const item = await loadEditable(agent.db, kind, key);
  if (!item || (!item.isLive && !item.draft && isKeyed(kind))) {
    throw new ToolError('not_found', `No ${nounOf(kind)} with id ${key}.`);
  }
  return item;
}

// ── Reading ─────────────────────────────────────────────────────────────

const listKinds = defineTool({
  name: 'list_kinds',
  title: 'List content kinds',
  description:
    'Lists every kind of content you can edit (pages, services, FAQs, site settings, …) with whether ' +
    'items have ids (keyed) or are single, whether they are built from sections, whether they have ' +
    'public pages, and any extra permission an edit needs. Start here, then use describe_kind.',
  input: z.object({}),
  capability: null,
  annotations: READ,
  async run() {
    const kinds = EDITABLE_KINDS.map((kind) => {
      const def: EditableDef = EDITABLE[kind];
      return {
        kind,
        label: def.label,
        singular: def.singular ?? null,
        keyed: isKeyed(kind),
        sections: def.sections === true,
        public_pages: hasPublicPages(kind),
        edit_needs: editPermission(kind)
      };
    });
    return { summary: `${kinds.length} kinds of content.`, data: { kinds } };
  }
});

const describeKind = defineTool({
  name: 'describe_kind',
  title: 'Describe a content kind',
  description:
    'Returns the fields of a kind and the JSON Schema of its stored content: the exact shape ' +
    'save_draft and create_item expect. For kinds built from sections it also lists the section ' +
    "(block) types; use describe_block for one block's fields.",
  input: z.object({ kind: kindInput }),
  capability: null,
  annotations: READ,
  async run({ kind }) {
    const def: EditableDef = EDITABLE[kind];
    const schema = jsonSchemaOf(def.schema);
    const fields = describeFields(def.fields, schema);
    const data: Row = {
      kind,
      label: def.label,
      keyed: isKeyed(kind),
      fields,
      required_fields: requiredPaths(schema),
      schema,
      ...(schema ? {} : { schema_note: 'Not representable as JSON Schema; follow the fields.' })
    };
    if (def.sections) {
      data.blocks = blockTypesFor(kind).map((type) => ({
        type,
        label: blockRegistry[type].label,
        use_for: BLOCK_GUIDE[type].useFor
      }));
      data.guide_note = 'Read get_guide (topic overview) before you plan the sections.';
    }
    return { summary: `${def.label}: ${fields.length} fields.`, data };
  }
});

const describeBlock = defineTool({
  name: 'describe_block',
  title: 'Describe a section type',
  description:
    "Returns one section (block) type's fields, the JSON Schema of its stored data, the data of a " +
    'new empty section, and its guide: what it is for and not for, when each layout fits, its ' +
    'content budget and what keeps its two sides balanced. Use it before add_section or ' +
    'update_section.',
  input: z.object({
    type: z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]]).describe('The block type.')
  }),
  capability: null,
  annotations: READ,
  async run({ type }) {
    const block = blockRegistry[type];
    const schema = jsonSchemaOf(block.schema);
    return {
      summary: `${block.label} (${type}).`,
      data: {
        type,
        label: block.label,
        fields: describeFields(block.fields, schema),
        required_fields: requiredPaths(schema),
        schema,
        empty_data: emptySectionData(type),
        guide: BLOCK_GUIDE[type],
        empty_data_note:
          'empty_data is only a starting point: it leaves required fields empty. Fill every path in ' +
          'required_fields (in data for add_section) or the save is refused.'
      }
    };
  }
});

const listItemsTool = defineTool({
  name: 'list_items',
  title: 'List items',
  description:
    'Lists the live items of a keyed kind (pages, services, FAQs, …) by title, with id, path and ' +
    'whether each is published. Page with limit and offset; next_offset is null on the last page. ' +
    'Single items (site_settings, header_nav, footer) are read with get_item.',
  input: z.object({
    kind: kindInput,
    search: z.string().max(100).optional().describe('Part of the title to look for.'),
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).default(0)
  }),
  capability: null,
  annotations: READ,
  async run({ kind, search, limit, offset }, agent) {
    const { items, total } = await listItems(agent.db, kind, { search, limit, offset });
    const next = offset + items.length;
    return {
      summary: `${items.length} of ${total} ${EDITABLE[kind].label.toLowerCase()}.`,
      data: { items, total, next_offset: items.length > 0 && next < total ? next : null }
    };
  }
});

const getItem = defineTool({
  name: 'get_item',
  title: 'Get an item',
  description:
    'Returns one item: its content (the open draft if there is one, otherwise the live version), the ' +
    "live version separately when a draft exists, the draft's status and whether you saved it, its " +
    'version (pass it as expected_version when saving), its public path and its admin link.',
  input: z.object({ kind: kindInput, key: keyInput }),
  capability: null,
  annotations: READ,
  async run({ kind, key }, agent) {
    const t = resolveTarget(kind, key);
    const item = await loadExisting(agent, t.kind, t.entityKey);
    const draft = item.draft
      ? {
          status: item.draft.status,
          action: item.draft.action,
          publish_at: item.draft.publishAt,
          updated_at: item.draft.updatedAt,
          by_you:
            item.draft.updatedBy === agent.userId && item.draft.updatedClient === agent.clientId
        }
      : null;
    return {
      summary: `${nounOf(t.kind)} ${t.entityKey}, version ${item.version}${
        draft ? `, with an open ${draft.status}${draft.by_you ? ' by you' : ''}` : ''
      }.`,
      data: {
        key: t.entityKey,
        version: item.version,
        is_live: item.isLive,
        content: item.stored,
        ...(item.draft ? { live: item.live } : {}),
        draft,
        path: publicPathOf(t.kind, item.stored),
        admin_url: editHref(t.kind, t.entityKey)
      }
    };
  }
});

const previewLinkTool = defineTool({
  name: 'preview_link',
  title: 'Preview link',
  description:
    "Returns a 30-minute link that shows the item's open draft on the website. Share it with the user " +
    'before publishing. The item needs an open draft.',
  input: z.object({ kind: kindInput, key: keyInput }),
  capability: null,
  annotations: { readOnlyHint: true },
  async run({ kind, key }, agent) {
    const t = resolveTarget(kind, key);
    const item = await loadEditable(agent.db, t.kind, t.entityKey);
    if (!item?.draft) throw new ToolError('invalid', 'Nothing to preview: save a draft first.');
    const path =
      t.kind === 'section_template'
        ? `/preview/template/${t.entityKey}`
        : (publicPathOf(t.kind, item.stored) ?? '/');
    const url = await previewLink(agent.db, item.draft.queueId, path);
    return { summary: `Preview of ${path} (valid 30 minutes): ${url}`, data: { url, path } };
  }
});

// ── Drafts ──────────────────────────────────────────────────────────────

const createItem = defineTool({
  name: 'create_item',
  title: 'Create an item',
  description:
    'Creates a new item of a keyed kind as a draft (nothing goes live until published). The payload is ' +
    "the full stored content (describe_kind). Sections, and a custom section's rows, columns and " +
    'elements, get a new id when they have none. Returns the new id, its version and the path.',
  input: z.object({ kind: kindInput, payload: payloadInput, changeset_id: changesetInput }),
  capability: 'draft',
  async run({ kind, payload: given, changeset_id }, agent) {
    if (!isKeyed(kind)) {
      throw new ToolError('invalid', `${EDITABLE[kind].label} is a single item; use save_draft.`);
    }
    const payload = defOf(kind).sections ? withSectionIds(given) : given;
    const key = crypto.randomUUID();
    const queueId = await saveStoredDraft(agent.db, kind, key, payload, {
      changesetId: changeset_id
    });
    const version = await latestVersion(agent.db, kind, key);
    return {
      summary: `Created a draft ${nounOf(kind)} with id ${key}.`,
      data: { key, version, queue_id: queueId, path: publicPathOf(kind, payload) }
    };
  }
});

const saveDraft = defineTool({
  name: 'save_draft',
  title: 'Save a draft',
  description:
    'Saves the full stored content of an item as its draft (nothing goes live). Read it first with ' +
    'get_item and pass its version as expected_version. To change one section of a page, use ' +
    'update_section instead. Returns the new version.',
  input: z.object({
    kind: kindInput,
    key: keyInput,
    payload: payloadInput,
    expected_version: expectedVersionInput,
    changeset_id: changesetInput
  }),
  capability: 'draft',
  async run({ kind, key, payload, expected_version, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    requireSettingsFor(agent, t.kind);
    const queueId = await saveStoredDraft(agent.db, t.kind, t.entityKey, payload, {
      changesetId: changeset_id,
      expectedVersion: expected_version
    });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return {
      summary: `Saved a draft, now version ${version}.`,
      data: { key: t.entityKey, version, queue_id: queueId }
    };
  }
});

/**
 * One section edit: load, apply, save. The save expects the version just loaded (or the one the
 * agent passed), so a change made in between is refused instead of lost.
 */
async function editSections(
  agent: AgentContext,
  input: { kind: EditableKind; key?: string; expected_version?: number; changeset_id?: string },
  apply: (stored: Row, kind: EditableKind) => { payload: Row; sectionId?: string }
): Promise<{ key: string; version: number; queueId: string; sectionId?: string }> {
  const t = resolveTarget(input.kind, input.key);
  const item = await loadExisting(agent, t.kind, t.entityKey);
  const { payload, sectionId } = apply(item.stored ?? {}, t.kind);
  const queueId = await saveStoredDraft(agent.db, t.kind, t.entityKey, payload, {
    changesetId: input.changeset_id,
    expectedVersion: input.expected_version ?? item.version
  });
  const version = await latestVersion(agent.db, t.kind, t.entityKey);
  return { key: t.entityKey, version, queueId, sectionId };
}

const sectionTarget = {
  kind: kindInput,
  key: keyInput,
  expected_version: expectedVersionInput,
  changeset_id: changesetInput
};

const addSectionTool = defineTool({
  name: 'add_section',
  title: 'Add a section',
  description:
    'Adds a section (block) to a page or other sectioned item, as a draft. data is merged over the ' +
    "block's empty data (describe_block), so send only the fields you set. position is 0 for the top; " +
    'omit it to add at the end. Returns the new section_id and version.',
  input: z.object({
    ...sectionTarget,
    type: z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]]).describe('The block type.'),
    data: z.record(z.string(), z.unknown()).optional().describe("The section's fields."),
    position: z.number().int().min(0).optional().describe('Where to insert it (0 is the top).')
  }),
  capability: 'draft',
  async run(input, agent) {
    const out = await editSections(agent, input, (stored, kind) =>
      addSection(stored, { type: input.type, data: input.data, position: input.position }, kind)
    );
    return {
      summary: `Added a ${input.type} section (id ${out.sectionId}); now version ${out.version}.`,
      data: { key: out.key, section_id: out.sectionId, version: out.version, queue_id: out.queueId }
    };
  }
});

const updateSectionTool = defineTool({
  name: 'update_section',
  title: 'Update a section',
  description:
    'Changes one section of a page or other sectioned item, as a draft. data is merged into the ' +
    "section's data (only the fields you send change); replaceData replaces all of it; hidden shows " +
    'or hides the section. Send data or replaceData, not both. Returns the new version.',
  input: z.object({
    ...sectionTarget,
    section_id: sectionIdInput,
    data: z.record(z.string(), z.unknown()).optional().describe('Fields to change.'),
    replaceData: z
      .record(z.string(), z.unknown())
      .optional()
      .describe("The section's complete new data."),
    hidden: z.boolean().optional().describe('true hides the section on the site.')
  }),
  capability: 'draft',
  async run(input, agent) {
    const out = await editSections(agent, input, (stored, kind) => ({
      payload: updateSection(
        stored,
        input.section_id,
        { data: input.data, replaceData: input.replaceData, hidden: input.hidden },
        kind
      )
    }));
    return {
      summary: `Updated section ${input.section_id}; now version ${out.version}.`,
      data: {
        key: out.key,
        section_id: input.section_id,
        version: out.version,
        queue_id: out.queueId
      }
    };
  }
});

const moveSectionTool = defineTool({
  name: 'move_section',
  title: 'Move a section',
  description:
    'Moves one section to a new position (0 is the top) on a page or other sectioned item, as a ' +
    'draft. Returns the new version.',
  input: z.object({
    ...sectionTarget,
    section_id: sectionIdInput,
    to_index: z.number().int().min(0).describe('The new position (0 is the top).')
  }),
  capability: 'draft',
  async run(input, agent) {
    const out = await editSections(agent, input, (stored, kind) => ({
      payload: moveSection(stored, input.section_id, input.to_index, kind)
    }));
    return {
      summary: `Moved section ${input.section_id} to position ${input.to_index}; now version ${out.version}.`,
      data: {
        key: out.key,
        section_id: input.section_id,
        version: out.version,
        queue_id: out.queueId
      }
    };
  }
});

const removeSectionTool = defineTool({
  name: 'remove_section',
  title: 'Remove a section',
  description:
    'Removes one section from a page or other sectioned item, as a draft (the live page is unchanged ' +
    'until published, and every version is kept). Returns the new version.',
  input: z.object({ ...sectionTarget, section_id: sectionIdInput }),
  capability: 'draft',
  async run(input, agent) {
    const out = await editSections(agent, input, (stored, kind) => ({
      payload: removeSection(stored, input.section_id, kind)
    }));
    return {
      summary: `Removed section ${input.section_id}; now version ${out.version}.`,
      data: { key: out.key, version: out.version, queue_id: out.queueId }
    };
  }
});

const discardDraftTool = defineTool({
  name: 'discard_draft',
  title: 'Discard a draft',
  description:
    "Throws away the item's open draft (or cancels its schedule); the live version stays as it is. " +
    'Returns the version.',
  input: z.object({ kind: kindInput, key: keyInput, changeset_id: changesetInput }),
  capability: 'draft',
  annotations: { destructiveHint: true },
  async run({ kind, key, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    requireSettingsFor(agent, t.kind);
    const id = await requireDraft(
      agent,
      t.kind,
      t.entityKey,
      'Nothing to discard: there is no open draft.'
    );
    await discardDraft(agent.db, id, { changesetId: changeset_id });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return { summary: 'Discarded the draft.', data: { key: t.entityKey, version } };
  }
});

// ── Going live ──────────────────────────────────────────────────────────

const publish = defineTool({
  name: 'publish',
  title: 'Publish',
  description:
    "Publishes the item's open draft to the live website now. Only publish when the user asks; show " +
    'them a preview_link first. Returns the new version.',
  input: z.object({ kind: kindInput, key: keyInput, changeset_id: changesetInput }),
  capability: 'publish',
  async run({ kind, key, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    requireSettingsFor(agent, t.kind);
    const id = await requireDraft(
      agent,
      t.kind,
      t.entityKey,
      'Nothing to publish: save a draft first.'
    );
    await publishDraft(agent.db, id, { changesetId: changeset_id });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return {
      summary: `Published; now version ${version}. The site refreshes in a moment.`,
      data: { key: t.entityKey, version }
    };
  }
});

const schedule = defineTool({
  name: 'schedule',
  title: 'Schedule publishing',
  description:
    "Schedules the item's open draft to go live at a time (ISO 8601 with a time zone offset, e.g. " +
    '2026-12-01T09:00:00+05:30). Returns the minute it will go live.',
  input: z.object({
    kind: kindInput,
    key: keyInput,
    at: z.iso.datetime({ offset: true }).describe('When to publish, ISO 8601 with an offset.'),
    changeset_id: changesetInput
  }),
  capability: 'publish',
  async run({ kind, key, at, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    requireSettingsFor(agent, t.kind);
    const id = await requireDraft(
      agent,
      t.kind,
      t.entityKey,
      'Nothing to schedule: save a draft first.'
    );
    const minute = await scheduleDraft(agent.db, id, at, { changesetId: changeset_id });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return {
      summary: `Scheduled to go live at ${minute}.`,
      data: { key: t.entityKey, publish_at: minute, version }
    };
  }
});

const unschedule = defineTool({
  name: 'unschedule',
  title: 'Unschedule',
  description:
    'Cancels a scheduled publish; the change goes back to being a draft. Returns the version.',
  input: z.object({ kind: kindInput, key: keyInput, changeset_id: changesetInput }),
  capability: 'publish',
  async run({ kind, key, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    requireSettingsFor(agent, t.kind);
    const id = await requireDraft(
      agent,
      t.kind,
      t.entityKey,
      'Nothing is scheduled for this item.'
    );
    await unscheduleDraft(agent.db, id, { changesetId: changeset_id });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return { summary: 'Unscheduled; it is a draft again.', data: { key: t.entityKey, version } };
  }
});

const deleteItemTool = defineTool({
  name: 'delete_item',
  title: 'Delete an item',
  description:
    'Deletes a keyed item (page, service, FAQ, …) from the live website now. A copy stays in its ' +
    'history and it can be restored. Only delete when the user asks. Returns the version.',
  input: z.object({
    kind: kindInput,
    key: z.uuid().describe('The item id (uuid).'),
    changeset_id: changesetInput
  }),
  capability: 'delete',
  annotations: { destructiveHint: true },
  async run({ kind, key, changeset_id }, agent) {
    const t = resolveTarget(kind, key);
    await deleteItem(agent.db, t.kind, t.entityKey, { changesetId: changeset_id });
    const version = await latestVersion(agent.db, t.kind, t.entityKey);
    return {
      summary: `Deleted ${nounOf(t.kind)} ${t.entityKey}; version ${version} keeps a copy.`,
      data: { key: t.entityKey, version }
    };
  }
});

export const contentTools: McpTool[] = [
  listKinds,
  describeKind,
  describeBlock,
  listItemsTool,
  getItem,
  previewLinkTool,
  createItem,
  saveDraft,
  addSectionTool,
  updateSectionTool,
  moveSectionTool,
  removeSectionTool,
  discardDraftTool,
  publish,
  schedule,
  unschedule,
  deleteItemTool
];
