import { describe, expect, it } from 'vitest';
import {
  altSchema,
  kindOf,
  MEDIA_PATH,
  mediaPath,
  registerSchema,
  uploadRequestSchema
} from './schema';

const uuid = '0b6f0f53-3f6c-4c2a-9d0f-6b1f3a2f9c11';

describe('media schemas', () => {
  it('mints random dated paths that the register check accepts', () => {
    const path = mediaPath('image/webp', uuid, new Date('2026-03-04T00:00:00Z'));
    expect(path).toBe(`2026/03/${uuid}.webp`);
    expect(MEDIA_PATH.test(path)).toBe(true);
  });

  it('refuses SVG and oversized files', () => {
    expect(uploadRequestSchema.safeParse({ mime: 'image/svg+xml', bytes: 10 }).success).toBe(false);
    expect(
      uploadRequestSchema.safeParse({ mime: 'image/png', bytes: 11 * 1024 * 1024 }).success
    ).toBe(false);
  });

  it('takes short MP4 and WebM videos up to 25 MB, images up to 10 MB', () => {
    expect(
      uploadRequestSchema.safeParse({ mime: 'video/mp4', bytes: 20 * 1024 * 1024 }).success
    ).toBe(true);
    const big = uploadRequestSchema.safeParse({ mime: 'video/webm', bytes: 26 * 1024 * 1024 });
    expect(big.success).toBe(false);
    expect(big.error?.issues[0]?.message).toBe('Videos must be 25 MB or smaller.');
    const image = uploadRequestSchema.safeParse({ mime: 'image/png', bytes: 20 * 1024 * 1024 });
    expect(image.error?.issues[0]?.message).toBe('Images must be 10 MB or smaller.');
    expect(uploadRequestSchema.safeParse({ mime: 'video/quicktime', bytes: 10 }).success).toBe(
      false
    );
    const path = mediaPath('video/mp4', uuid, new Date('2026-12-01T00:00:00Z'));
    expect(path).toBe(`2026/12/${uuid}.mp4`);
    expect(
      registerSchema.safeParse({
        path,
        mime: 'video/mp4',
        bytes: 10,
        width: 1920,
        height: 1080,
        alt: 'x'
      }).success
    ).toBe(true);
    expect(kindOf('video/webm')).toBe('video');
    expect(kindOf('image/gif')).toBe('image');
  });

  it('requires alt text', () => {
    expect(altSchema.safeParse('   ').success).toBe(false);
    expect(altSchema.parse('  Team at work ')).toBe('Team at work');
  });

  it('refuses a path the server did not mint', () => {
    expect(
      registerSchema.safeParse({
        path: '../secrets.png',
        mime: 'image/png',
        bytes: 10,
        width: 1,
        height: 1,
        alt: 'x'
      }).success
    ).toBe(false);
  });
});
