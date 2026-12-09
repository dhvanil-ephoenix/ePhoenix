import { describe, expect, it } from 'vitest';
import { validateLeadForm } from './lead-form';

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const valid = {
  fullName: 'Ana Example',
  email: 'ana@example.com',
  phoneNumber: '+91 00000 00000',
  companyName: 'Acme',
  projectDetails: 'We need an app.'
};

describe('validateLeadForm', () => {
  it('accepts the live form’s fields and reads the consent checkbox', () => {
    expect(validateLeadForm(form({ ...valid, agreeToMarketing: 'on' }))).toEqual({
      ok: true,
      values: { ...valid, agreeToMarketing: true }
    });
    const result = validateLeadForm(form(valid));
    expect(result.ok && result.values.agreeToMarketing).toBe(false);
  });

  it('allows an empty phone and company', () => {
    expect(validateLeadForm(form({ ...valid, phoneNumber: '', companyName: '' })).ok).toBe(true);
  });

  it('reports each invalid field once', () => {
    const result = validateLeadForm(
      form({ fullName: ' ', email: 'nope', phoneNumber: 'call me', projectDetails: '' })
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        fullName: 'Required',
        email: 'Enter a valid email address',
        phoneNumber: 'Enter a valid phone number',
        projectDetails: 'Required'
      }
    });
  });

  it('rejects overly long input', () => {
    const result = validateLeadForm(form({ ...valid, projectDetails: 'x'.repeat(4001) }));
    expect(!result.ok && result.errors.projectDetails).toBe('This is too long');
  });
});

describe('lead form on the server', () => {
  it('keeps zod’s compiled checks (jitless is for the browser only)', async () => {
    const { z } = await import('zod');
    expect(z.config().jitless).not.toBe(true);
  });
});
