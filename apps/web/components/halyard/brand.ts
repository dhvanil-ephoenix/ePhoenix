/**
 * The short brand word Halyard sets as its logo and huge footer wordmark (one word, "Halyard"):
 * the first word of the site name ("ePhoenix" from "ePhoenix Solutions"), or the name itself.
 */
export function brandWord(siteName: string): string {
  const first = siteName.trim().split(/\s+/)[0];
  return first || siteName.trim();
}
