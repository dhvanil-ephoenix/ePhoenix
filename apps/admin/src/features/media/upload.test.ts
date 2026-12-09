import { describe, expect, it, vi } from 'vitest';

vi.mock('./actions', () => ({
  createMediaUpload: vi.fn<() => void>(),
  registerMedia: vi.fn<() => void>()
}));
vi.mock('@ephoenix/db/browser', () => ({ createBrowserClient: vi.fn<() => void>() }));
vi.mock('@ephoenix/db/queries', () => ({ MEDIA_BUCKET: 'media' }));

const { checkFile } = await import('./upload');

const file = (type: string, megabytes: number) =>
  ({ type, size: Math.round(megabytes * 1024 * 1024) }) as File;

describe('checkFile', () => {
  it('takes images and short videos, each within its own limit', () => {
    expect(checkFile(file('image/png', 2))).toBeNull();
    expect(checkFile(file('video/mp4', 20))).toBeNull();
    expect(checkFile(file('image/png', 12))).toBe('Images must be 10 MB or smaller.');
    expect(checkFile(file('video/webm', 30))).toBe('Videos must be 25 MB or smaller.');
    expect(checkFile(file('image/svg+xml', 1))).toMatch(/^Upload a JPEG/);
  });

  it('keeps a field to the kind it takes', () => {
    expect(checkFile(file('video/mp4', 1), 'image')).toBe(
      'Choose an image (JPEG, PNG, WebP, AVIF or GIF) for this field.'
    );
    expect(checkFile(file('image/jpeg', 1), 'video')).toBe(
      'Choose a video (MP4 or WebM) for this field.'
    );
    expect(checkFile(file('video/mp4', 1), 'video')).toBeNull();
  });
});
