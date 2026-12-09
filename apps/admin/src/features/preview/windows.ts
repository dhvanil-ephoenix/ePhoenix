import type { LivePreviewKind } from '@ephoenix/content/live-preview';

/** The device preview tab of an item. */
export const previewHref = (kind: LivePreviewKind, key: string) => `/preview/${kind}/${key}`;

/** Window names, so each item has one preview tab, and the preview can find its editor. */
export const previewWindowName = (key: string) => `ephx-preview-${key}`;
export const editorWindowName = (key: string) => `ephx-editor-${key}`;

/**
 * Brings the named tab to the front, opening `href` in it only when it is not open yet: a tab
 * that is already there is never reloaded (an editor would lose what is not saved). Must run in a
 * click (browsers block window.open otherwise). False when the browser blocked it.
 */
export function focusOrOpen(name: string, href: string): boolean {
  const tab = window.open('', name);
  if (!tab) return false;
  let fresh = true;
  try {
    // Same origin: an open tab of ours has a real address; a new one is about:blank.
    fresh = tab.location.href === 'about:blank';
  } catch {
    fresh = true;
  }
  if (fresh) tab.location.href = href;
  tab.focus();
  return true;
}
