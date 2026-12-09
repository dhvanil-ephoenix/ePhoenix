import { describe, expect, it } from 'vitest';
import { buildThemeVars } from './theme';

const seeded = {
  primary: '#0d99ff',
  secondary: '#085c99',
  dark: '#1e1d28',
  tint: '#f3faff',
  font: 'Poppins'
};

describe('buildThemeVars', () => {
  it('turns a valid theme into the four colour custom properties', () => {
    expect(buildThemeVars(seeded)).toEqual({
      ok: true,
      vars: {
        '--color-primary': '#0d99ff',
        '--color-secondary': '#085c99',
        '--color-dark': '#1e1d28',
        '--color-tint': '#f3faff'
      }
    });
  });

  it('lower-cases hex digits', () => {
    const result = buildThemeVars({ ...seeded, primary: '#0D99FF' });
    expect(result.ok && result.vars['--color-primary']).toBe('#0d99ff');
  });

  it('never emits the font or any other field', () => {
    const result = buildThemeVars({ ...seeded, extra: 'red' });
    expect(result.ok && Object.keys(result.vars).sort()).toEqual([
      '--color-dark',
      '--color-primary',
      '--color-secondary',
      '--color-tint'
    ]);
  });

  it.each([
    ['a named colour', 'red'],
    ['a short hex', '#09f'],
    ['hex with alpha', '#0d99ff80'],
    ['a CSS injection attempt', '#0d99ff;background:url(x)'],
    ['a closing brace', '#0d99ff}'],
    ['a var() reference', 'var(--x)'],
    ['an empty string', '']
  ])('rejects %s', (_label, value) => {
    const result = buildThemeVars({ ...seeded, primary: value });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain('primary');
  });

  it.each([
    ['null', null],
    ['a string', '#0d99ff'],
    ['an array', ['#0d99ff']],
    [
      'a missing colour',
      { primary: '#0d99ff', secondary: '#085c99', dark: '#1e1d28', font: 'Poppins' }
    ]
  ])('rejects %s', (_label, value) => {
    expect(buildThemeVars(value).ok).toBe(false);
  });
});
