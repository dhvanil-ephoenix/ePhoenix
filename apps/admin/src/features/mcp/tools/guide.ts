import 'server-only';
import { BLOCK_TYPES } from '@ephoenix/content';
import { checkPage, GUIDE_TOPICS, guideText, type Finding } from '@ephoenix/content/guide';
import { z } from 'zod';
import { loadEditable, resolveTarget } from '@/features/publishing/core';
import {
  EDITABLE,
  EDITABLE_KINDS,
  type EditableDef,
  type EditableKind
} from '@/features/publishing/entities';
import { defineTool, ToolError, type McpTool } from '../tool';

/*
 * The rule book (packages/content/src/guide): get_guide reads it, check_page measures a page
 * against it. Both only read.
 */

const READ = { readOnlyHint: true, idempotentHint: true } as const;

const TOPICS = [...GUIDE_TOPICS, ...BLOCK_TYPES] as [string, ...string[]];

/** The kinds built from sections: the ones a page check applies to. */
const SECTIONED_KINDS = EDITABLE_KINDS.filter((kind) => {
  const def: EditableDef = EDITABLE[kind];
  return def.sections === true;
});

const getGuide = defineTool({
  name: 'get_guide',
  title: 'Read the page-building guide',
  description:
    'The rule book for building pages: which block to use for what content, how much content ' +
    'each block holds, how to keep both sides of a section balanced, how sections follow each ' +
    'other, headings, writing, and how to rebuild a page from a reference. Read topic overview ' +
    'before you build or restructure a page, and a block type (e.g. accordion) before you fill ' +
    "one. Topics: overview, patterns (content → block table), blocks (every block's guide), " +
    'rhythm, choosing, balance, headings, writing, reference, or a block type.',
  input: z.object({
    topic: z.enum(TOPICS).optional().describe('The topic or block type (default overview).')
  }),
  capability: null,
  annotations: READ,
  async run({ topic = 'overview' }) {
    const text = guideText(topic);
    if (!text) throw new ToolError('invalid', `No guide topic "${topic}".`);
    return { summary: text, data: { topic, topics: TOPICS } };
  }
});

const toFinding = (f: Finding) => ({
  section_id: f.sectionId,
  position: f.position,
  type: f.type,
  rule: f.rule,
  message: f.message,
  suggestion: f.suggestion
});

const checkPageTool = defineTool({
  name: 'check_page',
  title: 'Check a page against the guide',
  description:
    'Checks the sections of an item (its open draft, otherwise its live version) against the ' +
    'guide: blocks used for content another block is made for, a page with no rhythm, sections ' +
    'whose two sides cannot end together, items far apart in length, text over budget, headings ' +
    'out of order, placeholder text. Pass source_url when the page was modelled on another site: ' +
    'its name must not appear. Run it after building or restructuring a page; fix everything in ' +
    '`fix` before you show the preview_link, and weigh `consider`.',
  input: z.object({
    kind: z
      .enum(SECTIONED_KINDS as [EditableKind, ...EditableKind[]])
      .describe('A kind built from sections (page, service, industry, case study).'),
    key: z.uuid().describe('The item id (uuid).'),
    source_url: z.url().optional().describe('The page this one was modelled on, if any.')
  }),
  capability: null,
  annotations: READ,
  async run({ kind, key, source_url }, agent) {
    const t = resolveTarget(kind, key);
    const def: EditableDef = t.def;
    const item = await loadEditable(agent.db, t.kind, t.entityKey);
    if (!item || (!item.isLive && !item.draft)) {
      throw new ToolError('not_found', `No ${def.singular ?? def.label} with id ${key}.`);
    }
    const stored = (item.stored ?? {}) as Record<string, unknown>;
    const sections = Array.isArray(stored.sections) ? stored.sections : [];
    const title =
      typeof stored.title === 'string'
        ? stored.title
        : typeof stored.name === 'string'
          ? stored.name
          : '';
    const findings = checkPage(sections, { title, sourceUrl: source_url ?? null });
    const fix = findings.filter((f) => f.severity === 'fix').map(toFinding);
    const consider = findings.filter((f) => f.severity === 'consider').map(toFinding);
    const checked = item.draft ? 'draft' : 'live';
    return {
      summary: findings.length
        ? `Checked the ${checked} (${sections.length} sections): ${fix.length} to fix, ${consider.length} to consider.`
        : `Checked the ${checked} (${sections.length} sections): nothing to fix.`,
      data: { kind: t.kind, key: t.entityKey, version: item.version, checked, fix, consider }
    };
  }
});

export const guideTools: McpTool[] = [getGuide, checkPageTool];
