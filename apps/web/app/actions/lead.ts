'use server';

import { createPublicClient } from '@ephoenix/db/public';
import { getSiteUrl } from '@ephoenix/seo';
import { cookies, headers } from 'next/headers';
import { validateLeadForm, type LeadFormState } from '@/lib/lead-form';
import { ipHash, leadPayload, leadSource, rpcErrorState } from '@/lib/lead-submit';
import {
  LEAD_TOKEN_COOKIE,
  checkToken,
  issueToken,
  leadFormSecret,
  tokenCookieOptions
} from '@/lib/lead-token';
import { uiText } from '@/lib/ui-text';

const MIN_SUBMIT_SECRET_LENGTH = 32;

function echo(form: FormData): LeadFormState['values'] {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.slice(0, 4000) : '';
  };
  return {
    fullName: text('fullName'),
    email: text('email'),
    phoneNumber: text('phoneNumber'),
    companyName: text('companyName'),
    projectDetails: text('projectDetails'),
    agreeToMarketing: form.get('agreeToMarketing') === 'on'
  };
}

/**
 * Lead form submit (works with and without JavaScript through useActionState):
 * 1. the honeypot `website` must be empty (a filled one gets a fake success, nothing is stored);
 * 2. the fill-time cookie must be valid and at least 3 s old;
 * 3. the fields must pass the same schema as the browser check;
 * 4. submit_lead(payload, ip_hash, secret) stores it; the database rate-limits and re-validates.
 */
export async function submitLead(previous: LeadFormState, form: FormData): Promise<LeadFormState> {
  const attempt = previous.attempt + 1;
  const values = echo(form);

  const honeypot = form.get('website');
  if (typeof honeypot === 'string' && honeypot.trim() !== '') {
    return { status: 'success', message: null, fieldErrors: {}, values: {}, attempt };
  }

  const secret = leadFormSecret();
  const submitSecret = process.env.LEAD_SUBMIT_SECRET?.trim();
  if (!secret || !submitSecret || submitSecret.length < MIN_SUBMIT_SECRET_LENGTH) {
    console.error(
      '[lead] LEAD_FORM_SECRET or LEAD_SUBMIT_SECRET is missing or shorter than 32 characters'
    );
    return {
      status: 'error',
      message: uiText.leadForm.unavailable,
      fieldErrors: {},
      values,
      attempt
    };
  }

  const jar = await cookies();
  const requestHeaders = await headers();
  const token = checkToken(jar.get(LEAD_TOKEN_COOKIE)?.value, secret);
  if (token !== 'ok') {
    if (token !== 'too-fast') {
      const secure =
        requestHeaders.get('x-forwarded-proto') === 'https' || getSiteUrl().startsWith('https:');
      jar.set(LEAD_TOKEN_COOKIE, issueToken(secret), tokenCookieOptions(secure));
    }
    return { status: 'error', message: uiText.leadForm.tooFast, fieldErrors: {}, values, attempt };
  }

  const checked = validateLeadForm(form);
  if (!checked.ok) {
    return {
      status: 'error',
      message: uiText.leadForm.checkFields,
      fieldErrors: checked.errors,
      values,
      attempt
    };
  }

  const source = leadSource(requestHeaders.get('referer'), new URL(getSiteUrl()).origin);
  const { error } = await createPublicClient().rpc('submit_lead', {
    p_payload: leadPayload(checked.values, source),
    p_ip_hash: ipHash(requestHeaders, secret),
    p_secret: submitSecret
  });
  if (error) {
    if (error.code !== 'P0429' && error.code !== 'P0422')
      console.error('[lead] submit_lead failed', error);
    return rpcErrorState(error, values, attempt);
  }
  return { status: 'success', message: null, fieldErrors: {}, values: {}, attempt };
}
