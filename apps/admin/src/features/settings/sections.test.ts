import type { FieldDef } from '@ephoenix/content/fields';
import { describe, expect, it } from 'vitest';
import { settingsFields } from './fields';
import { settingsSections } from './sections';

describe('settingsSections', () => {
  it('puts every settings field in exactly one section', () => {
    const sections = settingsSections(settingsFields);
    const placed = sections.flatMap((section) => section.fields.map((field) => field.name));
    expect(placed.toSorted()).toEqual(settingsFields.map((field) => field.name).toSorted());
    expect(sections.map((section) => section.title)).toEqual([
      'General',
      'Brand',
      'Contact',
      'Search',
      'Analytics'
    ]);
  });

  it('keeps an unplaced field in a last section, and drops empty ones', () => {
    const fields = [
      { name: 'name', label: 'Site name', type: 'text' },
      { name: 'newsletter', label: 'Newsletter', type: 'text' }
    ] as FieldDef[];
    expect(settingsSections(fields).map((s) => [s.id, s.fields.map((f) => f.name)])).toEqual([
      ['general', ['name']],
      ['more', ['newsletter']]
    ]);
  });
});
