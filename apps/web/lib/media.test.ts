import { describe, expect, it } from 'vitest';
import { isLogo, type MediaImage } from './media';

const image = (alt: string): MediaImage => ({ src: '/x.webp', width: 300, height: 90, alt });

describe('isLogo', () => {
  it('is true when the alt text calls the image a logo', () => {
    expect(isLogo(image('MDLink logo'))).toBe(true);
    expect(isLogo(image('Logo of Element Engineering'))).toBe(true);
  });

  it('is false for a photo, a word that only contains "logo", or no image', () => {
    expect(isLogo(image('Jon Doolen, smiling, in a blue jacket'))).toBe(false);
    expect(isLogo(image('A technology logotype wall'))).toBe(false);
    expect(isLogo(null)).toBe(false);
    expect(isLogo(undefined)).toBe(false);
  });
});
