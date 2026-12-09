/**
 * Times for the schedule picker. A `datetime-local` input holds a wall-clock time with no zone
 * ("2026-12-24T09:00"); the server wants an absolute instant. These convert between the two in the
 * browser's own time zone.
 */

/** The `datetime-local` value (local time, minute precision) for `now` plus an offset. */
export function localInput(offsetMs = 0, now: number = Date.now()): string {
  const d = new Date(now + offsetMs);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The `datetime-local` value showing an instant (an ISO string) in local time. */
export function localInputFor(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The instant (ISO) a `datetime-local` value means here, or null when it is empty or invalid. */
export function toInstant(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local)) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Why a chosen time can't be used, or null. It must be at least a minute ahead. */
export function scheduleProblem(local: string, now: number = Date.now()): string | null {
  const at = toInstant(local);
  if (!at) return 'Choose a date and time.';
  return new Date(at).getTime() < now + 60_000 ? 'Choose a time in the future.' : null;
}

/** The browser's time zone, for the picker's hint ("Europe/London"), or null if unknown. */
export function timeZoneName(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
