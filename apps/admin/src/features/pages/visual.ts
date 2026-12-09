import { PREVIEW_DEVICES, type PreviewDeviceName } from '@ephoenix/content/live-preview';

/** The visual editor's devices, widest first (its canvas shows one at a time). */
export const CANVAS_DEVICES = PREVIEW_DEVICES.toReversed();
export type CanvasDevice = PreviewDeviceName;
export const isCanvasDevice = (value: unknown): value is CanvasDevice =>
  CANVAS_DEVICES.some((device) => device.name === value);

/**
 * The canvas frame: the page laid out at the device's width, scaled down as a whole to fit the
 * canvas's width (never up), and as tall in CSS pixels as fills the canvas's height once scaled.
 */
export function canvasFrame(deviceWidth: number, canvas: { width: number; height: number }) {
  if (canvas.width <= 0 || canvas.height <= 0) return { scale: 1, width: deviceWidth, height: 0 };
  const scale = Math.max(Math.min(1, canvas.width / deviceWidth), 0.1);
  return { scale, width: deviceWidth, height: Math.round(canvas.height / scale) };
}

/** Whether the page the frame last rendered holds the section with this id. */
export function docHas(doc: { sections: unknown[] } | null, id: string): boolean {
  return !!doc?.sections.some(
    (section) =>
      typeof section === 'object' && section !== null && (section as { id?: unknown }).id === id
  );
}

/** Whether a key press here is typing (a text field or editable text), not an editor shortcut. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean; type?: string } | null;
  if (!el?.tagName) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
    el.type ?? 'text'
  );
}
