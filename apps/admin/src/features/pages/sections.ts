import { isBlockType, sectionForm } from '@ephoenix/content';
import type { SectionForm } from './components/page-builder';

/** Stored sections → form values for each block's fields (unknown types are dropped). */
export function toSectionForms(stored: unknown): SectionForm[] {
  const list = Array.isArray(stored) ? (stored as Record<string, unknown>[]) : [];
  return list.flatMap((s) => {
    const type = String(s?.type ?? '');
    if (!isBlockType(type)) return [];
    return [
      {
        id: String(s.id),
        type,
        hidden: s.hidden === true,
        data: sectionForm(type).fromRow(s.data)
      }
    ];
  });
}
