// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { initialLeadFormState, validateLeadForm } from './lead-form';

describe('lead form in the browser', () => {
  it('turns off zod’s compiled checks, so its `new Function` probe never trips the CSP', () => {
    expect(z.config().jitless).toBe(true);
  });

  it('still validates, and starts from an empty, idle state', () => {
    const data = new FormData();
    data.set('fullName', 'Ana');
    data.set('email', 'not-an-email');
    data.set('projectDetails', 'A site');
    expect(validateLeadForm(data)).toEqual({ ok: false, errors: { email: expect.any(String) } });
    expect(initialLeadFormState).toEqual({
      status: 'idle',
      message: null,
      fieldErrors: {},
      values: {},
      attempt: 0
    });
  });
});
