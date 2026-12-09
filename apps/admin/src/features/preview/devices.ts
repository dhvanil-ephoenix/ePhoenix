import { PREVIEW_DEVICES, type PreviewDeviceName } from '@ephoenix/content/live-preview';

/** A preset device, or the custom width. */
export type DeviceId = PreviewDeviceName | 'custom';

export const DEVICE_IDS: readonly DeviceId[] = [...PREVIEW_DEVICES.map((d) => d.name), 'custom'];

export const CUSTOM_LIMITS = { min: 320, max: 2560, height: 900 } as const;

export type Zoom = 'fit' | '50' | '75' | '100';
export const ZOOMS: readonly Zoom[] = ['fit', '50', '75', '100'];

/** What the preview tab remembers between visits (localStorage). */
export interface PreviewSettings {
  shown: DeviceId[];
  rotated: DeviceId[];
  customWidth: number;
  zoom: Zoom;
  sync: boolean;
}

export const DEFAULT_SETTINGS: PreviewSettings = {
  shown: ['phone', 'tablet', 'laptop', 'desktop'],
  rotated: [],
  customWidth: 1024,
  zoom: 'fit',
  sync: true
};

const isDevice = (v: unknown): v is DeviceId => DEVICE_IDS.includes(v as DeviceId);

export const clampWidth = (n: number) =>
  Math.round(Math.min(Math.max(Number.isFinite(n) ? n : 0, CUSTOM_LIMITS.min), CUSTOM_LIMITS.max));

const deviceList = (x: unknown) =>
  Array.isArray(x) ? DEVICE_IDS.filter((id) => x.includes(id)) : null;

/** Stored settings, checked: anything unknown or missing falls back to the default. */
export function readSettings(raw: string | null): PreviewSettings {
  let value: unknown;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch {
    value = null;
  }
  const v = (typeof value === 'object' && value ? value : {}) as Record<string, unknown>;
  const shown = deviceList(v.shown);
  return {
    shown: shown?.length ? shown : DEFAULT_SETTINGS.shown,
    rotated: deviceList(v.rotated) ?? [],
    customWidth:
      typeof v.customWidth === 'number' ? clampWidth(v.customWidth) : DEFAULT_SETTINGS.customWidth,
    zoom: ZOOMS.includes(v.zoom as Zoom) ? (v.zoom as Zoom) : DEFAULT_SETTINGS.zoom,
    sync: typeof v.sync === 'boolean' ? v.sync : DEFAULT_SETTINGS.sync
  };
}

export interface DeviceView {
  id: DeviceId;
  label: string;
  width: number;
  height: number;
  rotatable: boolean;
  rotated: boolean;
}

/** The devices to draw, in order (narrowest preset first, custom last), at their CSS size. */
export function deviceViews(settings: PreviewSettings, only: DeviceId | null = null): DeviceView[] {
  const shown = only ? [only] : DEVICE_IDS.filter((id) => settings.shown.includes(id));
  return shown.filter(isDevice).map((id) => {
    if (id === 'custom')
      return {
        id,
        label: 'Custom',
        width: clampWidth(settings.customWidth),
        height: CUSTOM_LIMITS.height,
        rotatable: false,
        rotated: false
      };
    const device = PREVIEW_DEVICES.find((d) => d.name === id)!;
    const rotated = device.rotatable && settings.rotated.includes(id);
    return {
      id,
      label: device.label,
      width: rotated ? device.height : device.width,
      height: rotated ? device.width : device.height,
      rotatable: device.rotatable,
      rotated
    };
  });
}

/**
 * One scale for every device, so they keep their real proportions to each other: at "fit", the
 * largest that puts them all in one row inside the canvas (never above 100%); otherwise the zoom.
 * `chrome` is the height each device's caption takes; `gap` the space between devices.
 */
export function scaleFor(
  zoom: Zoom,
  views: readonly Pick<DeviceView, 'width' | 'height'>[],
  canvas: { width: number; height: number },
  { gap, chrome }: { gap: number; chrome: number }
): number {
  if (zoom !== 'fit') return Number(zoom) / 100;
  if (!views.length || canvas.width <= 0 || canvas.height <= 0) return 1;
  const totalWidth = views.reduce((sum, v) => sum + v.width, 0);
  const tallest = Math.max(...views.map((v) => v.height));
  const byWidth = (canvas.width - gap * (views.length - 1)) / totalWidth;
  const byHeight = (canvas.height - chrome) / tallest;
  return Math.max(Math.min(1, byWidth, byHeight), 0.1);
}
