/** What every server action returns: data, or one message for the editor. */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

// Postgres error codes our RPCs raise with an editor-facing message.
const READABLE = new Set(['P0404', 'P0409', 'P0422', '23514', '23505']);

/** The message to show for an error thrown by an action or returned by Supabase. */
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (code === '42501') return 'You do not have permission to do that.';
    if (code === '23505') return 'That already exists.';
    if (typeof code === 'string' && READABLE.has(code) && typeof message === 'string')
      return message;
    if (error instanceof ActionError) return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/** An error whose message is safe to show to the editor. */
export class ActionError extends Error {}

/** Runs an action body and turns any failure into `{ ok: false, error }`. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    // Next.js redirects and notFound() are thrown; let them through.
    if (error && typeof error === 'object' && 'digest' in error) throw error;
    if (!(error instanceof ActionError) && !(error as { code?: unknown })?.code) {
      console.error(error);
    }
    return { ok: false, error: errorMessage(error) };
  }
}
