import { createHash } from 'node:crypto';
import { isInternalPath } from '@ephoenix/content';
import { z } from 'zod';
import type { LeadFormErrors, LeadFormState, LeadFormValues } from './lead-form';
import { uiText } from './ui-text';

const utmValue = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[\w .:/+-]+$/);

export interface LeadSource {
  sourcePath: string | null;
  utm: { source: string | null; medium: string | null; campaign: string | null };
}

/**
 * Where the form was sent from, read from the Referer (the page URL, query included): the path
 * and the utm_source/utm_medium/utm_campaign parameters. Only a same-site Referer counts, and
 * every value is validated; anything else is null.
 */
export function leadSource(referer: string | null, siteOrigin: string): LeadSource {
  const empty: LeadSource = {
    sourcePath: null,
    utm: { source: null, medium: null, campaign: null }
  };
  if (!referer) return empty;
  let url: URL;
  try {
    url = new URL(referer);
  } catch {
    return empty;
  }
  if (url.origin !== siteOrigin) return empty;
  const utm = (name: string) => {
    const parsed = utmValue.safeParse(url.searchParams.get(name) ?? undefined);
    return parsed.success ? parsed.data : null;
  };
  return {
    sourcePath: isInternalPath(url.pathname) ? url.pathname : null,
    utm: { source: utm('utm_source'), medium: utm('utm_medium'), campaign: utm('utm_campaign') }
  };
}

/** sha256 of the client IP (first X-Forwarded-For hop, else X-Real-IP) and the form secret. */
export function ipHash(headers: Headers, secret: string): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || headers.get('x-real-ip')?.trim() || '';
  return createHash('sha256').update(`${ip}${secret}`).digest('hex');
}

/** The submit_lead payload: the form fields plus sourcePath and utm. */
export function leadPayload(values: LeadFormValues, source: LeadSource) {
  return { ...values, sourcePath: source.sourcePath, utm: source.utm };
}

const FIELDS = new Set([
  'fullName',
  'email',
  'phoneNumber',
  'companyName',
  'projectDetails',
  'agreeToMarketing'
]);

/**
 * Maps a submit_lead error to form state. P0429: rate limited. P0422: validation, with
 * "field: message" pairs (separated by ';') in the message when the database names a field.
 */
export function rpcErrorState(
  error: { code?: string; message?: string } | null,
  values: LeadFormState['values'],
  attempt: number
): LeadFormState {
  const base = { status: 'error' as const, values, attempt, fieldErrors: {} as LeadFormErrors };
  if (error?.code === 'P0429') return { ...base, message: uiText.leadForm.tooManyRequests };
  if (error?.code === 'P0422') {
    const fieldErrors: LeadFormErrors = {};
    const general: string[] = [];
    for (const part of (error.message ?? '').split(';')) {
      const match = /^\s*([A-Za-z]+)\s*:\s*(.+?)\s*$/.exec(part);
      if (match?.[1] && match[2] && FIELDS.has(match[1])) {
        fieldErrors[match[1] as keyof LeadFormErrors] = match[2];
      } else if (part.trim()) {
        general.push(part.trim());
      }
    }
    return {
      ...base,
      fieldErrors,
      message: Object.keys(fieldErrors).length
        ? uiText.leadForm.checkFields
        : (general[0] ?? uiText.leadForm.checkFields)
    };
  }
  return { ...base, message: uiText.leadForm.failed };
}
