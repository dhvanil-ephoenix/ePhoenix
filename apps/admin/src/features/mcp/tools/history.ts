import 'server-only';
import { diffPayload } from '@ephoenix/content';
import { z } from 'zod';
import {
  beginChangeset,
  closeChangeset,
  getChangeset,
  getVersion,
  listChangesets,
  listDeleted,
  listVersions,
  restoreVersion,
  revertChangeset,
  RESTORE_MODES
} from '@/features/history/core';
import {
  contentAfter,
  describePath,
  entityName,
  eventLabel,
  summarizeValue
} from '@/features/history/labels';
import { loadEditable, resolveTarget, type Db } from '@/features/publishing/core';
import {
  EDITABLE,
  EDITABLE_KINDS,
  kindOf,
  type EditableKind
} from '@/features/publishing/entities';
import { defineTool, requireCapability, ToolError, type McpTool } from '../tool';

/*
 * Versions and changesets for AI agents: every change to the site is a numbered version that can
 * be compared and restored, and a changeset groups one task's changes so the task can be undone
 * as a whole. All of it runs on the shared history core (features/history/core.ts).
 */

type Kind = EditableKind | 'media';
const KINDS = ['media', ...EDITABLE_KINDS] as [Kind, ...Kind[]];
const kindSchema = z.enum(KINDS);

/** Version numbers are Postgres int: larger values are refused here, not by the database. */
const MAX_INT = 2_147_483_647;

/** What list_deleted can return: every content kind, images and redirects. */
type DeletedKind = Kind | 'redirect';
const DELETED_KINDS = [...KINDS, 'redirect'] as [DeletedKind, ...DeletedKind[]];
const deletedKindSchema = z.enum(DELETED_KINDS);

/** The entity_type list_deleted filters on for a kind. */
const entityTypeOf = (kind: DeletedKind) =>
  kind === 'media' || kind === 'redirect' ? kind : EDITABLE[kind].entityType;
const modeSchema = z.enum(RESTORE_MODES).default('draft');
const changesetId = z
  .uuid()
  .optional()
  .describe('The open changeset this change belongs to (from begin_changeset).');

/** entity_type and entity_key for a kind: EDITABLE's mapping, or media by its id. */
function target(kind: EditableKind | 'media', key: string | undefined) {
  if (kind === 'media') {
    const id = z.uuid().safeParse(key);
    if (!id.success) throw new ToolError('invalid', 'Give the media id as key.');
    return { entityType: 'media', entityKey: id.data };
  }
  const t = resolveTarget(kind, key);
  return { entityType: t.def.entityType, entityKey: t.entityKey };
}

/** Whether the item exists at all: an image row, or a content item that is live or has a draft. */
async function itemExists(
  agent: { db: Db },
  kind: Kind,
  t: { entityType: string; entityKey: string }
): Promise<boolean> {
  if (kind === 'media') {
    const { data, error } = await agent.db
      .from('media')
      .select('id')
      .eq('id', t.entityKey)
      .maybeSingle();
    if (error) throw error;
    return data !== null;
  }
  const item = await loadEditable(agent.db, kind, t.entityKey);
  return item !== null && (item.isLive || item.draft !== null);
}

const MAX_VALUE_CHARS = 2000;

/** A raw value for the model, cut down when very long (the readable summary is kept beside it). */
export function trimValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'string') {
    return value.length > MAX_VALUE_CHARS
      ? `${value.slice(0, MAX_VALUE_CHARS)}… (${value.length - MAX_VALUE_CHARS} more characters)`
      : value;
  }
  const json = JSON.stringify(value);
  if (json === undefined || json.length <= MAX_VALUE_CHARS) return value;
  return { truncated: true, characters: json.length };
}

export const beginChangesetTool = defineTool({
  name: 'begin_changeset',
  title: 'Begin a changeset',
  description:
    'Starts a changeset: a named group for the changes of one task (for example "Refresh the About page"). ' +
    'Returns its id. Pass that id as changeset_id to EVERY change you make for the task, so the whole task can ' +
    'later be reviewed and undone at once with revert_changeset. Call close_changeset when the task is done.',
  input: z.object({
    title: z.string().min(1).max(200).describe('What the task is, in a few words.')
  }),
  capability: 'draft',
  async run({ title }, agent) {
    const id = await beginChangeset(agent.db, title);
    return {
      summary: `Changeset "${title}" started (id ${id}). Pass changeset_id "${id}" to every change for this task.`,
      data: { id, title }
    };
  }
});

export const closeChangesetTool = defineTool({
  name: 'close_changeset',
  title: 'Close a changeset',
  description:
    'Marks a changeset as done once every change of the task is made. It can still be reverted.',
  input: z.object({ id: z.uuid() }),
  capability: 'draft',
  annotations: { idempotentHint: true },
  async run({ id }, agent) {
    await closeChangeset(agent.db, id);
    return { summary: 'Changeset closed.', data: { id, status: 'closed' } };
  }
});

export const listChangesetsTool = defineTool({
  name: 'list_changesets',
  title: 'List changesets',
  description:
    'Changesets (tasks) by every admin and agent, newest first: title, who, status (open, closed, reverted), ' +
    'how many items and changes. Page back with `before` and `before_id` set to the created_at and id of the ' +
    'last one you got.',
  input: z.object({
    limit: z.number().int().min(1).max(100).default(20),
    before: z.iso.datetime({ offset: true }).optional(),
    before_id: z.uuid().optional()
  }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ limit, before, before_id }, agent) {
    if (Boolean(before) !== Boolean(before_id)) {
      throw new ToolError(
        'invalid',
        'Give both before and before_id (from the last changeset), or neither.'
      );
    }
    const changesets = await listChangesets(agent.db, {
      limit,
      before: before && before_id ? { at: before, id: before_id } : null
    });
    return {
      summary: `${changesets.length} changeset${changesets.length === 1 ? '' : 's'}.`,
      data: { changesets }
    };
  }
});

export const getChangesetTool = defineTool({
  name: 'get_changeset',
  title: 'Get a changeset',
  description:
    'One changeset and every item it touched: the item (kind, key, label), its events, and the version ' +
    'before the changeset (null when the item did not exist) and the last version in it. Compare them with ' +
    'diff_versions(from_id = before_version_id, to_id = after_version_id).',
  input: z.object({ id: z.uuid() }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ id }, agent) {
    const changeset = await getChangeset(agent.db, id);
    const items = changeset.items.map((item) => {
      const entity = entityName(item.entity_type, item.entity_key, item.label);
      return {
        kind: entity.kind ?? (item.entity_type === 'media' ? 'media' : item.entity_type),
        key: item.entity_key,
        label: entity.text,
        events: item.events,
        first_version: item.first_seq,
        last_version: item.last_seq,
        before_version_id: item.before_revision_id,
        after_version_id: item.after_revision_id
      };
    });
    return {
      summary: `"${changeset.title}" (${changeset.status}): ${items.length} item${items.length === 1 ? '' : 's'}.`,
      data: { ...changeset, items }
    };
  }
});

export const revertChangesetTool = defineTool({
  name: 'revert_changeset',
  title: 'Revert a changeset',
  description:
    'Undoes everything a changeset did, as a new "Revert: …" changeset (which can itself be reverted). Every ' +
    'item goes back to how it was live before the changeset. mode "draft" (default) leaves the result as ' +
    'drafts to review; "publish" puts it live and needs the publish permission. Fails, changing nothing, when ' +
    'someone changed one of the items afterwards; the error lists them.',
  input: z.object({ id: z.uuid(), mode: modeSchema }),
  capability: 'draft',
  annotations: { destructiveHint: true },
  async run({ id, mode }, agent) {
    if (mode === 'publish') requireCapability(agent, 'publish');
    const revertId = await revertChangeset(agent.db, { changesetId: id, mode });
    return {
      summary:
        mode === 'publish'
          ? `Reverted and published, as changeset ${revertId}.`
          : `Reverted as drafts, as changeset ${revertId}. Publish them when the user agrees.`,
      data: { revert_changeset_id: revertId, mode }
    };
  }
});

export const listVersionsTool = defineTool({
  name: 'list_versions',
  title: 'List versions',
  description:
    "An item's versions, newest first: number (seq), event (baseline, draft, published, scheduled, discarded, " +
    'deleted, restored, or media_* for images), who and when. kind is a content kind or "media"; key is the ' +
    "item's id (leave it out for site_settings, header_nav and footer). Page back with before_seq.",
  input: z.object({
    kind: kindSchema,
    key: z.string().optional(),
    limit: z.number().int().min(1).max(100).default(20),
    before_seq: z.number().int().min(1).max(MAX_INT).optional()
  }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ kind, key, limit, before_seq }, agent) {
    const t = target(kind, key);
    const versions = await listVersions(agent.db, { ...t, limit, beforeSeq: before_seq ?? null });
    if (versions.length === 0 && before_seq === undefined && !(await itemExists(agent, kind, t))) {
      throw new ToolError(
        'not_found',
        kind === 'media'
          ? 'No image with that id.'
          : `No ${kind.replace('_', ' ')} with that key (it has no versions and is not live).`
      );
    }
    return {
      summary: versions.length
        ? `${versions.length} version${versions.length === 1 ? '' : 's'}, newest v${versions[0]!.seq}.`
        : 'No versions yet.',
      data: {
        kind,
        key: t.entityKey,
        versions: versions.map((v) => ({ ...v, event_label: eventLabel(v.event) }))
      }
    };
  }
});

export const getVersionTool = defineTool({
  name: 'get_version',
  title: 'Get a version',
  description:
    'One version with its full content (payload). For a "deleted" version the payload is a copy of what was ' +
    'deleted; for media it is the image record.',
  input: z.object({ id: z.uuid() }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ id }, agent) {
    const version = await getVersion(agent.db, id);
    return {
      summary: `v${version.seq} (${eventLabel(version.event)}) of ${version.label ?? version.entity_type}.`,
      data: { ...version }
    };
  }
});

export const diffVersionsTool = defineTool({
  name: 'diff_versions',
  title: 'Compare two versions',
  description:
    'What changed between two versions of the same item, field by field, named as the editor names them ' +
    '("Section 2 (Call-to-action banner) › Heading"). Each change has field, change (added, removed, changed, ' +
    'moved), readable before/after text, and the raw values (very long ones are cut). Use from_id for the ' +
    'older version.',
  input: z.object({ from_id: z.uuid(), to_id: z.uuid() }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ from_id, to_id }, agent) {
    const [from, to] = await Promise.all([
      getVersion(agent.db, from_id),
      getVersion(agent.db, to_id)
    ]);
    if (from.entity_type !== to.entity_type || from.entity_key !== to.entity_key) {
      throw new ToolError('invalid', 'Both versions must be of the same item.');
    }
    const kind = from.entity_type === 'media' ? null : kindOf(from.entity_type, from.entity_key);
    const before = contentAfter(from);
    const after = contentAfter(to);
    const changes = diffPayload(before, after).map((entry) => {
      const { label, field } = describePath(
        kind,
        entry.path,
        entry.change === 'removed' ? before : after
      );
      if (entry.change === 'moved') {
        return {
          field: label,
          path: entry.path,
          change: entry.change,
          before: `Position ${(entry.from ?? 0) + 1}`,
          after: `Position ${(entry.to ?? 0) + 1}`
        };
      }
      return {
        field: label,
        path: entry.path,
        change: entry.change,
        before: entry.change === 'added' ? null : summarizeValue(entry.before, field),
        after: entry.change === 'removed' ? null : summarizeValue(entry.after, field),
        before_raw: trimValue(entry.before),
        after_raw: trimValue(entry.after)
      };
    });
    return {
      summary: changes.length
        ? `${changes.length} change${changes.length === 1 ? '' : 's'} from v${from.seq} to v${to.seq}.`
        : `No differences between v${from.seq} and v${to.seq}.`,
      data: { from: { id: from.id, seq: from.seq }, to: { id: to.id, seq: to.seq }, changes }
    };
  }
});

export const restoreVersionTool = defineTool({
  name: 'restore_version',
  title: 'Restore a version',
  description:
    'Brings a version back. Content: it becomes the open draft (mode "draft", the default) or goes live ' +
    '(mode "publish", needs the publish permission). A "deleted" version brings the deleted item back. Media: ' +
    'a deleted image is restored and its alt text set back (mode does not matter). Returns the draft id, or the ' +
    'media id.',
  input: z.object({ id: z.uuid(), mode: modeSchema, changeset_id: changesetId }),
  capability: 'draft',
  async run({ id, mode, changeset_id }, agent) {
    if (mode === 'publish') requireCapability(agent, 'publish');
    const result = await restoreVersion(agent.db, {
      versionId: id,
      mode,
      changesetId: changeset_id ?? null
    });
    return {
      summary:
        mode === 'publish' ? 'Restored and published.' : 'Restored as a draft; it is not live yet.',
      data: { id: result, mode }
    };
  }
});

export const listDeletedTool = defineTool({
  name: 'list_deleted',
  title: 'List deleted items',
  description:
    'Deleted items that can be brought back (images and redirects included), newest first. Restore one ' +
    'with restore_version(id = version_id). Page with limit and offset; next_offset is null on the last page.',
  input: z.object({
    kind: deletedKindSchema.optional(),
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).max(100_000).default(0)
  }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ kind, limit, offset }, agent) {
    const entityType = kind ? entityTypeOf(kind) : null;
    const rows = await listDeleted(agent.db, { entityType, limit, offset });
    // Kinds share an entity type (collections, catalog); keep only the asked-for one.
    const deleted = rows
      .map((row) => {
        const entity = entityName(row.entity_type, row.entity_key, row.label);
        return {
          version_id: row.revision_id,
          kind: entity.kind ?? row.entity_type,
          key: row.entity_key,
          label: entity.text,
          deleted_at: row.deleted_at,
          deleted_by: row.deleted_by_name
        };
      })
      .filter((row) => !kind || row.kind === kind);
    // A full page may have more after it (the kind filter can only shorten a page).
    const nextOffset = rows.length === limit ? offset + rows.length : null;
    return {
      summary: `${deleted.length} deleted item${deleted.length === 1 ? '' : 's'} can be restored.`,
      data: { deleted, offset, next_offset: nextOffset }
    };
  }
});

export const historyTools: McpTool[] = [
  beginChangesetTool,
  closeChangesetTool,
  listChangesetsTool,
  getChangesetTool,
  revertChangesetTool,
  listVersionsTool,
  getVersionTool,
  diffVersionsTool,
  restoreVersionTool,
  listDeletedTool
];
