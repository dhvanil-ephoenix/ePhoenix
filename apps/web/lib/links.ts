import { isHttpsUrl, isInternalPath } from '@ephoenix/content';
import { z } from 'zod';

export type SafeLink =
  | { kind: 'internal'; href: string }
  | { kind: 'external'; href: string }
  | { kind: 'mailto'; href: string }
  | { kind: 'tel'; href: string };

/**
 * Classifies a link from content. Only same-site paths (optionally with a #section of lower-case
 * words) and https:// URLs are links; anything else (javascript:, data:, http:, //host, malformed)
 * returns null and renders as plain text.
 */
export function safeLink(href: string | null | undefined): SafeLink | null {
  const value = href?.trim();
  if (!value) return null;
  if (isInternalPath(value)) return { kind: 'internal', href: value };
  const hash = value.indexOf('#');
  if (
    hash > 0 &&
    isInternalPath(value.slice(0, hash)) &&
    /^[a-z0-9-]{1,80}$/.test(value.slice(hash + 1))
  ) {
    return { kind: 'internal', href: value };
  }
  if (isHttpsUrl(value)) return { kind: 'external', href: value };
  return null;
}

const emailSchema = z.email();

/** mailto: link for a valid email address, or null. */
export function mailtoLink(email: string | null | undefined): SafeLink | null {
  const value = email?.trim();
  if (!value || !emailSchema.safeParse(value).success) return null;
  return { kind: 'mailto', href: `mailto:${value}` };
}

/** tel: link for a phone number (digits, spaces and + - ( ) only), or null. */
export function telLink(phone: string | null | undefined): SafeLink | null {
  const value = phone?.trim();
  if (!value || !/^\+?[\d\s()-]{5,30}$/.test(value)) return null;
  const digits = value.replace(/[^\d+]/g, '');
  return /^\+?\d{5,20}$/.test(digits) ? { kind: 'tel', href: `tel:${digits}` } : null;
}
