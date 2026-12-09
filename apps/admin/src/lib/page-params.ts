/** A positive page number from the URL (anything else → 1). */
export function pageParam(value: string | string[] | undefined, max = 10000): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : 1;
}

/** A trimmed search string from the URL, at most `max` characters. */
export function queryParam(value: string | string[] | undefined, max = 100): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? '').trim().slice(0, max);
}

/** Escapes % _ and \ for a SQL ILIKE pattern. */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
