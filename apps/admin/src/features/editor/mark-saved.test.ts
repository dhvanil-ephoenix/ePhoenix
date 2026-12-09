import { FormApi } from '@tanstack/react-form';
import { describe, expect, it } from 'vitest';
import { markSaved } from './mark-saved';

type Values = { title: string; sections: string[] };
const initial: Values = { title: 'New page', sections: [] };

function formWith(values: Values) {
  const form = new FormApi({ defaultValues: initial });
  form.mount();
  form.setFieldValue('title', values.title);
  form.setFieldValue('sections', values.sections);
  return form;
}

describe('markSaved', () => {
  it('marks what was saved as saved: nothing is left unsaved', () => {
    const form = formWith({ title: 'About', sections: ['hero', 'cta'] });
    expect(form.state.isDirty).toBe(true);
    markSaved(form, structuredClone(form.state.values));
    expect(form.state.isDirty).toBe(false);
    expect(form.state.values).toEqual({ title: 'About', sections: ['hero', 'cta'] });
  });

  it('keeps edits made while the save was in flight', () => {
    const form = formWith({ title: 'About us', sections: ['hero'] });
    markSaved(form, { title: 'About', sections: ['hero'] });
    expect(form.state.isDirty).toBe(true);
    expect(form.state.values.title).toBe('About us');
  });

  it('keeps the saved values when the editor re-renders before it remounts', () => {
    // useForm passes the editor's original values again on every render; until the editor
    // remounts with what was saved, they must not replace it (a Save then would store them).
    const form = formWith({ title: 'About', sections: ['hero', 'cta'] });
    markSaved(form, structuredClone(form.state.values));
    form.update({ defaultValues: initial });
    expect(form.state.values).toEqual({ title: 'About', sections: ['hero', 'cta'] });
  });
});
