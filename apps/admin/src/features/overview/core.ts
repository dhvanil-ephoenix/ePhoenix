/** Helpers for the Overview's cards. */

/** The average of the scores (0–100), rounded, or null when there are none. */
export function averageScore(scores: readonly number[]): number | null {
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

/** How a score reads: at least 80 is good, at least 50 needs work, anything lower is poor. */
export function scoreTone(score: number | null): 'good' | 'fair' | 'poor' | 'none' {
  if (score === null) return 'none';
  if (score >= 80) return 'good';
  return score >= 50 ? 'fair' : 'poor';
}

export type Loaded<T> = { ok: true; data: T } | { ok: false };

/**
 * Runs one card's query; a failure is logged and the card says so, so one slow or broken query
 * never takes the whole Overview down.
 */
export async function load<T>(what: string, run: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    console.error(`Overview: could not load ${what}`, error);
    return { ok: false };
  }
}
