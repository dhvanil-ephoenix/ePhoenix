import { FormApi } from '@tanstack/react-form';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { newSection } from '@/features/pages/section-ops';
import {
  ancestors,
  clearSubmitErrors,
  customPartOf,
  fieldName,
  issuesFrom,
  sectionIndexes,
  type RawIssue
} from './issues';

const SIDE = new Set(['path', 'slug', 'seo']);

function page() {
  const custom = newSection('custom');
  return {
    title: '',
    path: '/about',
    seo: { description: '' },
    sections: [newSection('hero'), newSection('tech_stack'), custom]
  };
}

describe('fieldName and ancestors', () => {
  it('names a path the way the form names its fields', () => {
    expect(fieldName(['sections', 2, 'data', 'groups', 1, 'tools'])).toBe(
      'sections[2].data.groups[1].tools'
    );
    expect(fieldName(['title'])).toBe('title');
    expect(fieldName([])).toBe('');
  });

  it('lists the field and each field around it, innermost first', () => {
    expect(ancestors(['sections', 1, 'data', 'groups', 0, 'name'])).toEqual([
      'sections[1].data.groups[0].name',
      'sections[1].data.groups[0]',
      'sections[1].data.groups',
      'sections[1].data',
      'sections[1]',
      'sections'
    ]);
  });
});

describe('issuesFrom', () => {
  it('sorts as the screen reads: main fields, sections in order, then the side panel', () => {
    const raw: RawIssue[] = [
      { path: ['seo', 'description'], message: 'Too long' },
      { path: ['sections', 1, 'data', 'heading'], message: 'Heading is required' },
      { path: ['title'], message: 'Page title is required' },
      { path: ['sections', 0, 'data', 'headline'], message: 'Headline is required' }
    ];
    const issues = issuesFrom(raw, page(), 'page', SIDE);
    expect(issues.map((issue) => issue.path)).toEqual([
      'title',
      'sections[0].data.headline',
      'sections[1].data.heading',
      'seo.description'
    ]);
  });

  it('names where each problem is, and its section and tab', () => {
    const raw: RawIssue[] = [
      { path: ['title'], message: 'Page title is required' },
      { path: ['sections', 1, 'data', 'groups', 1, 'tools'], message: 'Needs a tool' },
      { path: ['sections', 0, 'data', 'design', 'tone'], message: 'Choose a background' },
      { path: ['sections', 2, 'data', 'style', 'background'], message: 'Choose one' }
    ];
    const [title, hero, stack, custom] = issuesFrom(raw, page(), 'page', SIDE);
    expect(title).toMatchObject({ label: 'Page title', section: null, tab: null });
    expect(hero).toMatchObject({ section: 0, tab: 'design' });
    expect(hero!.label).toMatch(/^Section 1 \(Hero\) › /);
    expect(stack).toMatchObject({
      label: 'Section 2 (Tech stack) › Groups › Group 2 › Tools',
      section: 1,
      tab: 'content',
      message: 'Needs a tool'
    });
    expect(custom).toMatchObject({ section: 2, tab: 'design' });
    expect(custom!.label).toBe('Section 3 (Custom section) › Look › Background');
  });

  it('lists a field and message once', () => {
    const raw: RawIssue[] = [
      { path: ['title'], message: 'Page title is required' },
      { path: ['title'], message: 'Page title is required' },
      { path: ['title'], message: 'Too short' }
    ];
    expect(issuesFrom(raw, page(), 'page', SIDE)).toHaveLength(2);
  });

  it('finds the sections holding a problem', () => {
    const raw: RawIssue[] = [
      { path: ['sections', 2, 'data', 'name'], message: 'x' },
      { path: ['title'], message: 'x' },
      { path: ['sections', 0, 'data', 'headline'], message: 'x' },
      { path: ['sections', 2, 'data', 'rows'], message: 'y' }
    ];
    expect(sectionIndexes(issuesFrom(raw, page(), 'page', SIDE))).toEqual([0, 2]);
  });
});

describe('customPartOf', () => {
  const values = {
    sections: [
      newSection('hero'),
      {
        id: 's',
        type: 'custom',
        hidden: false,
        data: {
          rows: [
            { id: 'row-1', columns: [{ id: 'col-1', elements: [{ id: 'el-1' }, { id: 'el-2' }] }] }
          ]
        }
      }
    ]
  };

  it('finds the element a field is in, or the row for a row field', () => {
    const element = ['sections', 1, 'data', 'rows', 0, 'columns', 0, 'elements', 1, 'body'];
    expect(customPartOf(element, values)).toBe('el-2');
    expect(customPartOf(['sections', 1, 'data', 'rows', 0, 'gap'], values)).toBe('row-1');
    expect(customPartOf(['sections', 1, 'data', 'rows', 0, 'columns'], values)).toBe('row-1');
  });

  it('is null outside a custom section part', () => {
    expect(customPartOf(['sections', 1, 'data', 'name'], values)).toBeNull();
    expect(customPartOf(['sections', 0, 'data', 'headline'], values)).toBeNull();
    expect(customPartOf(['sections', 1, 'data', 'rows', 5, 'gap'], values)).toBeNull();
    expect(customPartOf(['title'], values)).toBeNull();
  });
});

describe('clearSubmitErrors', () => {
  const schema = z.object({
    title: z.string().min(1, 'Title is required'),
    items: z.array(z.object({ name: z.string().min(1, 'Name is required') }))
  });

  function setup() {
    const seen = { saved: 0, refused: 0 };
    const form = new FormApi({
      defaultValues: { title: 'About', items: [{ name: '' }] },
      validators: { onSubmit: schema },
      onSubmit: () => {
        seen.saved++;
      },
      onSubmitInvalid: () => {
        seen.refused++;
      }
    });
    form.mount();
    return { form, seen };
  }

  it('lets the next save check again after a fix where no field shows the error', async () => {
    const { form, seen } = setup();
    await form.handleSubmit();
    expect(seen.refused).toBe(1);
    // Fixed by replacing the list (as undo or a moved item does): the error stays where it was.
    form.setFieldValue('items', [{ name: 'Fixed' }]);
    await form.handleSubmit();
    expect(seen).toEqual({ saved: 0, refused: 2 });

    clearSubmitErrors(form);
    await form.handleSubmit();
    expect(seen).toEqual({ saved: 1, refused: 2 });
  });

  it('still refuses what is still wrong', async () => {
    const { form, seen } = setup();
    await form.handleSubmit();
    clearSubmitErrors(form);
    await form.handleSubmit();
    expect(seen).toEqual({ saved: 0, refused: 2 });
  });
});
