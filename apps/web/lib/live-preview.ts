import { blockRegistry, isBlockType } from '@ephoenix/content';
import { renderableSections, type PageSection } from '@/components/blocks/sections';

/** One entry of a live-preview page: a section to render, or a notice in its place. */
export type PreviewItem =
  | { kind: 'section'; section: PageSection }
  | { kind: 'invalid'; id: string; label: string; message: string };

function labelOf(type: unknown): string {
  return typeof type === 'string' && isBlockType(type) ? blockRegistry[type].label : 'Section';
}

/**
 * The editor's sections as the frame shows them: each one validated on its own (as a published
 * page would be), hidden ones left out, and one that does not validate (the admin marked it, or
 * this check failed) kept in its place as a notice, so the rest of the page still updates.
 */
export function previewItems(raw: readonly unknown[]): PreviewItem[] {
  const items: PreviewItem[] = [];
  for (const entry of raw) {
    const head = (typeof entry === 'object' && entry !== null ? entry : {}) as {
      id?: unknown;
      type?: unknown;
      hidden?: unknown;
      invalid?: unknown;
      label?: unknown;
      message?: unknown;
    };
    const id = typeof head.id === 'string' ? head.id : String(items.length);
    if (head.invalid === true) {
      items.push({
        kind: 'invalid',
        id,
        label: typeof head.label === 'string' ? head.label.slice(0, 80) : labelOf(head.type),
        message:
          typeof head.message === 'string' ? head.message.slice(0, 300) : 'Some fields need fixing.'
      });
      continue;
    }
    let problem: string | null = null;
    const [section] = renderableSections([entry], (reason, detail) => {
      if (reason !== 'hidden') problem = detail.replace(/^section \d+ \([^)]*\): /, '');
    });
    if (section) items.push({ kind: 'section', section });
    else if (problem)
      items.push({ kind: 'invalid', id, label: labelOf(head.type), message: problem });
  }
  return items;
}

/**
 * Consecutive renderable sections grouped into runs (each rendered as one PageSections, so the
 * sheets group as on the live page), with notices between them. `firstIndex` is the run's
 * position among the rendered sections.
 */
export type PreviewRun =
  | { kind: 'sections'; sections: PageSection[]; firstIndex: number }
  | { kind: 'invalid'; id: string; label: string; message: string };

export function previewRuns(items: readonly PreviewItem[]): PreviewRun[] {
  const runs: PreviewRun[] = [];
  let rendered = 0;
  for (const item of items) {
    if (item.kind === 'invalid') {
      runs.push(item);
      continue;
    }
    const last = runs.at(-1);
    if (last?.kind === 'sections') last.sections.push(item.section);
    else runs.push({ kind: 'sections', sections: [item.section], firstIndex: rendered });
    rendered++;
  }
  return runs;
}
