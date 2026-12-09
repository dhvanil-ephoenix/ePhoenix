import { copySection, sectionForm, type BlockType } from '@ephoenix/content';

type Row = Record<string, unknown>;

/** A section as the page builder's form holds it. */
export interface SectionForm {
  id: string;
  type: BlockType;
  hidden: boolean;
  data: Row;
}

/** A new, empty section of this type. */
export function newSection(type: BlockType): SectionForm {
  return {
    id: crypto.randomUUID(),
    type,
    hidden: false,
    data: sectionForm(type).empty()
  };
}

/** Where a section added "after" `after` goes: right after it, or at the end without one. */
export function insertAt(sections: readonly { id: string }[], after: string | null): number {
  const index = after ? sections.findIndex((section) => section.id === after) : -1;
  return index < 0 ? sections.length : index + 1;
}

/**
 * The form methods the operations use: TanStack Form's own array helpers on `sections`, so
 * errors and field state move with their section.
 */
export interface SectionsForm {
  getFieldValue: (name: 'sections') => unknown;
  pushFieldValue: (name: 'sections', value: SectionForm) => void;
  insertFieldValue: (name: 'sections', index: number, value: SectionForm) => unknown;
  moveFieldValues: (name: 'sections', from: number, to: number) => void;
  removeFieldValue: (name: 'sections', index: number) => unknown;
  setFieldValue: (name: string, value: unknown) => void;
}

/**
 * What the builder does to a page's sections, in one place for the form editor and the visual
 * editor: add one (after another, or at the end), move, duplicate, hide or show, and remove.
 * Nothing here limits the count: the builder checks the page is not full before adding.
 */
export function sectionOps(form: SectionsForm) {
  const list = () => (form.getFieldValue('sections') as SectionForm[] | undefined) ?? [];
  return {
    list,
    /** Adds `section` after the one with id `after` (at the end without it); returns its index. */
    insert(section: SectionForm, after: string | null = null): number {
      const sections = list();
      const at = insertAt(sections, after);
      if (at >= sections.length) form.pushFieldValue('sections', section);
      else void form.insertFieldValue('sections', at, section);
      return at;
    },
    /** Moves the section at `from` to `to`; false when either is out of range or they match. */
    move(from: number, to: number): boolean {
      const count = list().length;
      if (from === to || from < 0 || to < 0 || from >= count || to >= count) return false;
      form.moveFieldValues('sections', from, to);
      return true;
    },
    /** Puts a copy (new ids throughout) right after the section; returns the copy. */
    duplicate(index: number): SectionForm | null {
      const section = list()[index];
      if (!section) return null;
      const copy = copySection(structuredClone(section));
      void form.insertFieldValue('sections', index + 1, copy);
      return copy;
    },
    toggleHidden(index: number) {
      const section = list()[index];
      if (section) form.setFieldValue(`sections[${index}].hidden`, !section.hidden);
    },
    remove(index: number) {
      if (index >= 0 && index < list().length) void form.removeFieldValue('sections', index);
    }
  };
}

export type SectionOps = ReturnType<typeof sectionOps>;
