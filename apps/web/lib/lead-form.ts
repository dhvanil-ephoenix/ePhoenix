import { z } from 'zod';
import { uiText } from './ui-text';

/*
  In the browser, zod never tries to compile its checks with `new Function`: the site's CSP has no
  'unsafe-eval', and that attempt, though zod catches it, is logged as a policy violation (Chrome's
  Issues panel, Lighthouse "Best practices"). Set before the first schema below is built, which is
  when zod looks. The server keeps the compiled checks.
*/
if (typeof window !== 'undefined') z.config({ jitless: true });

/**
 * The lead form's fields, named as on the live site. The same schema checks the form in the
 * browser now and will check it on the server when submission is wired up (Phase 4).
 */
export const leadFormSchema = z.object({
  fullName: z.string().trim().min(1, uiText.form.required).max(120, uiText.form.tooLong),
  email: z.email(uiText.form.invalidEmail).max(254, uiText.form.tooLong),
  phoneNumber: z
    .string()
    .trim()
    .max(30, uiText.form.tooLong)
    .refine(
      (value) => value === '' || /^\+?[\d\s()-]{6,30}$/.test(value),
      uiText.form.invalidPhone
    ),
  companyName: z.string().trim().max(160, uiText.form.tooLong),
  projectDetails: z.string().trim().min(1, uiText.form.required).max(4000, uiText.form.tooLong),
  agreeToMarketing: z.boolean()
});

export type LeadFormValues = z.infer<typeof leadFormSchema>;
export type LeadFormErrors = Partial<Record<keyof LeadFormValues, string>>;

/**
 * What the form shows after a submit. Plain data, so it can travel in a server action response.
 * Here rather than in lead-submit.ts (server only), so the forms in the browser never load that.
 */
export interface LeadFormState {
  status: 'idle' | 'error' | 'success';
  message: string | null;
  fieldErrors: LeadFormErrors;
  /** Echoed back on error so the form can refill itself (also without JavaScript). */
  values: Partial<Record<keyof LeadFormValues, string | boolean>>;
  /** Changes on every response, to re-mount the form with the echoed values. */
  attempt: number;
}

export const initialLeadFormState: LeadFormState = {
  status: 'idle',
  message: null,
  fieldErrors: {},
  values: {},
  attempt: 0
};

/** Reads the form's FormData into the schema's shape and validates it. */
export function validateLeadForm(
  form: FormData
): { ok: true; values: LeadFormValues } | { ok: false; errors: LeadFormErrors } {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const parsed = leadFormSchema.safeParse({
    fullName: text('fullName'),
    email: text('email').trim(),
    phoneNumber: text('phoneNumber'),
    companyName: text('companyName'),
    projectDetails: text('projectDetails'),
    agreeToMarketing: form.get('agreeToMarketing') === 'on'
  });
  if (parsed.success) return { ok: true, values: parsed.data };
  const errors: LeadFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof LeadFormValues | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}
