import { z } from 'zod';

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'closed', 'spam'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface LeadFilters {
  status: LeadStatus | null;
  /** Search text, already reduced to safe characters. */
  q: string;
  page: number;
}

const statusSchema = z.enum(LEAD_STATUSES);

/** Filters from the URL. Search keeps letters, digits, spaces and @ . - _ + only. */
export function parseLeadFilters(params: {
  status?: string;
  q?: string;
  page?: string;
}): LeadFilters {
  const status = statusSchema.safeParse(params.status);
  const q = (params.q ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}@.\-_+ ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const page = Number.parseInt(params.page ?? '', 10);
  return {
    status: status.success ? status.data : null,
    q,
    page: Number.isInteger(page) && page > 0 ? Math.min(page, 10000) : 1
  };
}

/** PostgREST `or` filter for the search text (safe: only allowed characters remain). */
export function leadSearchFilter(q: string): string | null {
  if (!q) return null;
  const pattern = `*${q}*`;
  return ['full_name', 'email', 'company'].map((c) => `${c}.ilike.${pattern}`).join(',');
}

/** The same filters as a query string (for links and the CSV export). */
export function leadQuery(filters: Partial<LeadFilters>): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  if (filters.page && filters.page > 1) params.set('page', String(filters.page));
  const s = params.toString();
  return s ? `?${s}` : '';
}

function csvCell(value: string | number | boolean | null) {
  let s = value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * CSV with every cell quoted; a value starting with = + - @ (or a tab or
 * carriage return) is prefixed with ' so spreadsheets don't run it as a formula.
 */
export function toCsv(header: string[], rows: (string | number | boolean | null)[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
