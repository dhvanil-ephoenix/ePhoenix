/** The records opened lately, newest first, kept in this browser for the command menu. */

export interface RecentEntry {
  url: string;
  title: string;
}

export const RECENT_LIMIT = 8;
const KEY = 'admin:recent';

/** `list` with `entry` first, without an older copy of the same address, at most `limit` long. */
export function addRecent(
  list: readonly RecentEntry[],
  entry: RecentEntry,
  limit = RECENT_LIMIT
): RecentEntry[] {
  return [entry, ...list.filter((item) => item.url !== entry.url)].slice(0, limit);
}

/** What localStorage holds, or nothing when it is missing, unreadable or malformed. */
export function parseRecent(raw: string | null): RecentEntry[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (item): item is RecentEntry =>
          !!item &&
          typeof item === 'object' &&
          typeof (item as RecentEntry).url === 'string' &&
          typeof (item as RecentEntry).title === 'string' &&
          (item as RecentEntry).url.startsWith('/dashboard/')
      )
      .slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

export function readRecent(): RecentEntry[] {
  try {
    return parseRecent(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** Notes that a record was opened. */
export function rememberRecent(entry: RecentEntry) {
  try {
    localStorage.setItem(KEY, JSON.stringify(addRecent(readRecent(), entry)));
  } catch {
    // Private mode or full storage: the list just isn't kept.
  }
}
