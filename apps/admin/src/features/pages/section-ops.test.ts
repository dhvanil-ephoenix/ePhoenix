import { FormApi } from '@tanstack/react-form';
import { describe, expect, it } from 'vitest';
import {
  insertAt,
  newSection,
  sectionOps,
  type SectionForm,
  type SectionsForm
} from './section-ops';

const ids = (form: { state: { values: { sections: SectionForm[] } } }) =>
  form.state.values.sections.map((section) => section.id);

function setup() {
  const sections = [newSection('rich_text'), newSection('cta_banner'), newSection('faq')];
  const form = new FormApi({ defaultValues: { sections } });
  form.mount();
  return { form, ops: sectionOps(form as unknown as SectionsForm), sections };
}

describe('insertAt', () => {
  const list = [{ id: 'a' }, { id: 'b' }];
  it('goes after the given section, or at the end without one', () => {
    expect(insertAt(list, 'a')).toBe(1);
    expect(insertAt(list, 'b')).toBe(2);
    expect(insertAt(list, null)).toBe(2);
    expect(insertAt(list, 'gone')).toBe(2);
    expect(insertAt([], null)).toBe(0);
  });
});

describe('sectionOps', () => {
  it('adds a section after the selected one, or at the end', () => {
    const { form, ops, sections } = setup();
    const middle = newSection('statement');
    expect(ops.insert(middle, sections[0]!.id)).toBe(1);
    const last = newSection('offices');
    expect(ops.insert(last)).toBe(4);
    expect(ids(form)).toEqual([
      sections[0]!.id,
      middle.id,
      sections[1]!.id,
      sections[2]!.id,
      last.id
    ]);
  });

  it('moves a section, refusing moves past either end', () => {
    const { form, ops, sections } = setup();
    expect(ops.move(0, 2)).toBe(true);
    expect(ids(form)).toEqual([sections[1]!.id, sections[2]!.id, sections[0]!.id]);
    expect(ops.move(0, -1)).toBe(false);
    expect(ops.move(2, 3)).toBe(false);
    expect(ops.move(1, 1)).toBe(false);
  });

  it('duplicates a section right after it, with new ids', () => {
    const { form, ops, sections } = setup();
    const copy = ops.duplicate(1)!;
    expect(copy.id).not.toBe(sections[1]!.id);
    expect(copy.type).toBe('cta_banner');
    expect(ids(form)).toEqual([sections[0]!.id, sections[1]!.id, copy.id, sections[2]!.id]);
    expect(ops.duplicate(9)).toBeNull();
  });

  it('hides and shows a section, and removes one', () => {
    const { form, ops, sections } = setup();
    ops.toggleHidden(2);
    expect(form.state.values.sections[2]!.hidden).toBe(true);
    ops.toggleHidden(2);
    expect(form.state.values.sections[2]!.hidden).toBe(false);
    ops.remove(0);
    expect(ids(form)).toEqual([sections[1]!.id, sections[2]!.id]);
    ops.remove(5);
    expect(ids(form)).toHaveLength(2);
  });
});
