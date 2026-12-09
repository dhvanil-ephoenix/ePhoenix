import { describe, expect, it } from 'vitest';
import { emptyItem, fromRow, schemaFor, toRow, type FieldDef } from './fields';

const fields: FieldDef[] = [
  { name: 'title', label: 'Title', type: 'text', required: true, max: 10 },
  { name: 'email', label: 'Email', type: 'text', format: 'email' },
  { name: 'phone', label: 'Phone', type: 'text', format: 'phone' },
  { name: 'link', label: 'Link', type: 'href' },
  { name: 'count', label: 'Count', type: 'number', integer: true, min: 0, max: 5 },
  {
    name: 'kind',
    label: 'Kind',
    type: 'select',
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' }
    ]
  },
  { name: 'on', label: 'On', type: 'toggle' },
  { name: 'tags', label: 'Tags', type: 'tags', maxItems: 2 },
  { name: 'colour', label: 'Colour', type: 'color' },
  { name: 'image', label: 'Image', type: 'media' },
  {
    name: 'items',
    label: 'Items',
    type: 'list',
    maxItems: 2,
    fields: [{ name: 'name', label: 'Name', type: 'text', required: true }]
  },
  {
    name: 'extra',
    label: 'Extra',
    type: 'group',
    nullable: true,
    fields: [{ name: 'note', label: 'Note', type: 'textarea' }]
  }
];

const schema = schemaFor(fields);
const valid = {
  ...emptyItem(fields),
  title: 'Hello'
};

describe('emptyItem', () => {
  it('fills every field with its empty value', () => {
    expect(emptyItem(fields)).toEqual({
      title: '',
      email: '',
      phone: '',
      link: '',
      count: null,
      kind: '',
      on: false,
      tags: [],
      colour: '',
      image: null,
      items: [],
      extra: null
    });
  });
});

describe('schemaFor', () => {
  it('accepts a minimal valid form', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['title', ''],
    ['title', 'x'.repeat(11)],
    ['email', 'not-an-email'],
    ['phone', 'call me'],
    ['link', 'javascript:alert(1)'],
    ['count', 1.5],
    ['count', 6],
    ['kind', 'c'],
    ['tags', ['a', 'b', 'c']],
    ['colour', 'red'],
    ['image', 'not-a-uuid'],
    ['items', [{ name: 'a' }, { name: 'b' }, { name: 'c' }]],
    ['items', [{ name: '' }]]
  ])('rejects %s = %j', (name, value) => {
    expect(schema.safeParse({ ...valid, [name]: value }).success).toBe(false);
  });

  it('accepts a media id and a nested group', () => {
    expect(
      schema.safeParse({
        ...valid,
        image: '00000000-0000-4000-8000-000000000001',
        extra: { note: 'x' }
      }).success
    ).toBe(true);
  });
});

describe('fromRow / toRow', () => {
  it('fills defaults for a missing row', () => {
    expect(fromRow(fields, null)).toEqual(emptyItem(fields));
  });

  it('drops an empty optional href and nulls other empty strings', () => {
    const out = toRow(fields, { ...valid, title: '  Hi  ' });
    expect(out).not.toHaveProperty('link');
    expect(out.email).toBeNull();
    expect(out.title).toBe('Hi');
    expect(out.extra).toBeNull();
  });

  it('ignores unknown keys and bad shapes', () => {
    const form = fromRow(fields, { title: 'T', items: 'nope', tags: [1, 'a'], unknown: true });
    expect(form.items).toEqual([]);
    expect(form.tags).toEqual(['a']);
    expect(form).not.toHaveProperty('unknown');
  });
});
