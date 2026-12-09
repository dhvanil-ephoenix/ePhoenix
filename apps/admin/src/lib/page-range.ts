/**
 * PostgREST answers an offset past the last row with 416 and code PGRST103 ("Requested range not
 * satisfiable"). For a list that is simply an empty page. Use it after any `.range(...)` query:
 *
 *   const { data, error, count } = await query;
 *   const past = pastEnd(error);
 *   if (error && !past) throw error;
 *   const rows = past ? [] : (data ?? []);
 *   const total = past ? past.total : (count ?? rows.length);
 */
export function pastEnd(error: unknown): { total: number } | null {
  if (!error || typeof error !== 'object') return null;
  const { code, details } = error as { code?: unknown; details?: unknown };
  if (code !== 'PGRST103') return null;
  // "An offset of 500 was requested, but there are only 136 rows."
  const match = typeof details === 'string' ? /only (\d+) rows?/.exec(details) : null;
  return { total: match ? Number(match[1]) : 0 };
}
