import { timingSafeEqual } from 'node:crypto';

export interface LeadForEmail {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  company: string | null;
  details: string;
  source_path: string | null;
  created_at: string;
}

const ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};
/** Visitor input goes into HTML mail: escape it so it can't inject markup or links. */
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPE[c] ?? c);

/** One line, no control characters (safe in a mail header). */
export const oneLine = (value: string, max = 120) =>
  value
    // oxlint-disable-next-line no-control-regex -- stripping control characters is the point
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max);

/** Constant-time comparison of a shared-secret header. */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Where new-lead emails go: the setting, else the sales address, else nowhere. */
export function leadRecipient(settings: {
  lead_recipient: string | null;
  contact: unknown;
}): string | null {
  if (settings.lead_recipient) return settings.lead_recipient;
  const sales = (settings.contact as { emails?: { sales?: unknown } } | null)?.emails?.sales;
  return typeof sales === 'string' && sales ? sales : null;
}

/** Subject, plain text and HTML for one new lead. */
export function leadEmail(lead: LeadForEmail, siteName: string, adminUrl: string) {
  const rows: [string, string | null][] = [
    ['Name', lead.full_name],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Company', lead.company],
    ['Sent from', lead.source_path],
    ['Received', new Date(lead.created_at).toUTCString()]
  ];
  const link = `${adminUrl.replace(/\/+$/, '')}/dashboard/leads/${lead.id}`;
  const subject = oneLine(
    `New enquiry from ${lead.full_name}${lead.company ? ` (${lead.company})` : ''} · ${siteName}`,
    160
  );
  const text = [
    `New enquiry on ${siteName}`,
    '',
    ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    '',
    lead.details,
    '',
    `Open it in the admin: ${link}`
  ].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5">
<h2 style="margin:0 0 12px">New enquiry on ${escapeHtml(siteName)}</h2>
<table style="border-collapse:collapse">${rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:2px 12px 2px 0;color:#666">${escapeHtml(k)}</td><td>${escapeHtml(String(v))}</td></tr>`
    )
    .join('')}</table>
<p style="white-space:pre-wrap;margin:16px 0">${escapeHtml(lead.details)}</p>
<p><a href="${escapeHtml(link)}">Open it in the admin</a></p>
</div>`;
  return { subject, text, html };
}
