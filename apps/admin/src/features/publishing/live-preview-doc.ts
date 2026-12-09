import type { LivePreviewDoc, LivePreviewKind } from '@ephoenix/content/live-preview';
import { buildSection, defOf, publicPathOf } from './entities';

type Row = Record<string, unknown>;

/**
 * The builder's form values → what the live preview frame renders. Each section is built on its
 * own, exactly as saving would build it; one that does not validate yet goes as a marker with the
 * first thing to fix, so the frame shows a notice in its place and keeps the rest up to date.
 * Hidden sections go as just that, unchecked (the site leaves them out).
 */
export function livePreviewDoc(kind: LivePreviewKind, values: Row): LivePreviewDoc {
  const list = Array.isArray(values.sections) ? (values.sections as Row[]) : [];
  const sections = list.map((section) => {
    // A hidden section never shows, finished or not: the site drops it.
    if (section?.hidden === true) return { id: section.id, type: section.type, hidden: true };
    const built = buildSection(section);
    if (built.ok) return built.section;
    return {
      id: String(section?.id ?? ''),
      type: built.type,
      invalid: true,
      label: built.label ?? 'Section',
      message: built.error
    };
  });
  const titleField = defOf(kind).titleField ?? 'title';
  const doc: LivePreviewDoc = {
    title: String(values[titleField] ?? '').slice(0, 300),
    path: (publicPathOf(kind, values) ?? '/').slice(0, 300),
    sections
  };
  if (kind === 'case_study') {
    const client = values.client_name;
    doc.caseStudy = {
      clientName: typeof client === 'string' && client.trim() ? client.trim().slice(0, 200) : null,
      facts: values.facts
    };
  }
  return doc;
}
