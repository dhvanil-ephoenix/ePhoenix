import { describe, expect, it } from 'vitest';
import { siteThemeSchema } from './index';

const valid = {
  primary: '#0d99ff',
  secondary: '#085c99',
  dark: '#1e1d28',
  tint: '#f3faff'
};

describe('siteThemeSchema', () => {
  it('accepts the seeded theme', () => {
    expect(siteThemeSchema.parse(valid)).toEqual(valid);
  });

  it('accepts upper-case hex digits', () => {
    expect(siteThemeSchema.safeParse({ ...valid, primary: '#0D99FF' }).success).toBe(true);
  });

  it.each(['#09f', '0d99ff', '#0d99ffaa', 'blue', 'red;}body{display:none', ''])(
    'rejects the colour %j',
    (colour) => {
      const result = siteThemeSchema.safeParse({ ...valid, primary: colour });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe('primary must be a #rrggbb hex colour');
    }
  );

  it('requires every colour', () => {
    const { tint: _tint, ...rest } = valid;
    expect(siteThemeSchema.safeParse(rest).success).toBe(false);
  });
});
