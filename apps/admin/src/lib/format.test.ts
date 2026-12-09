import { describe, expect, it } from 'vitest';
import { formatBytes, formatDateTime } from './format';

describe('formatBytes', () => {
  it.each([
    [512, '512 B'],
    [2048, '2 KB'],
    [5 * 1024 * 1024, '5.0 MB'],
    [-1, '']
  ])('%d → %s', (bytes, out) => {
    expect(formatBytes(bytes)).toBe(out);
  });
});

describe('formatDateTime', () => {
  it('returns empty text for a missing date', () => {
    expect(formatDateTime(null)).toBe('');
  });

  it('includes the year and the time', () => {
    expect(formatDateTime('2030-01-02T03:04:00Z')).toMatch(/2030.*\d{2}:\d{2}/);
  });
});
