/**
 * Takes the editor to a field: waits for it to be on the page (opening its section, tab or item
 * renders it a moment later), then scrolls it to the middle of its scroll area, puts the cursor
 * in it and flashes it (`data-reveal`, styles/globals.css). A field that never appears (one with
 * no input of its own) is shown by the nearest field around it that does.
 */

/** How long to wait for the field to appear before settling for the field around it. */
const WAIT_MS = 1200;
/** How long the flash lasts (the CSS animation is a little shorter). */
const FLASH_MS = 2200;

const FOCUSABLE = [
  'input:not([type=hidden]):not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[contenteditable="true"]',
  'button:not([disabled])'
].join(',');

/** The element carrying `data-field` = `name` under `root`, if it is there. */
function fieldIn(root: ParentNode, name: string): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>('[data-field]')) {
    if (el.dataset.field === name) return el;
  }
  return null;
}

/** Scrolls to `el`, focuses what can be typed in (or pressed) inside it, and flashes it. */
export function showField(el: HTMLElement) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  el.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
  // Restart the flash when the same field is shown again.
  el.removeAttribute('data-reveal');
  void el.offsetWidth;
  el.setAttribute('data-reveal', '');
  window.setTimeout(() => el.removeAttribute('data-reveal'), FLASH_MS);
}

/**
 * Shows the first of `names` (a field, then each field around it) found under `root`. Waits for
 * the field itself, frame by frame (by timer while the tab is in the background, where frames
 * stop); once the wait is over, the nearest field around it that is there will do. Returns a
 * function that stops waiting.
 */
export function revealField(root: () => ParentNode | null, names: readonly string[]): () => void {
  const until = Date.now() + WAIT_MS;
  let stopped = false;
  let frame = 0;
  let timer = 0;

  const attempt = () => {
    if (stopped) return;
    const scope = root();
    const exact = scope && names[0] ? fieldIn(scope, names[0]) : null;
    if (exact) return showField(exact);
    if (Date.now() >= until) {
      for (const name of names.slice(1)) {
        const around = scope ? fieldIn(scope, name) : null;
        if (around) return showField(around);
      }
      return;
    }
    if (document.hidden) timer = window.setTimeout(attempt, 50);
    else frame = window.requestAnimationFrame(attempt);
  };
  attempt();

  return () => {
    stopped = true;
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}
