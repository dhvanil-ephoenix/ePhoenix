import { describe, expect, it } from 'vitest';
import { localInput, localInputFor, scheduleProblem, toInstant } from './schedule-time';

describe('schedule times', () => {
  const now = new Date('2026-12-04T10:15:42Z').getTime();

  it('turns a local wall-clock time into the same instant and back', () => {
    const local = localInput(0, now);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const at = toInstant(local);
    expect(at).not.toBeNull();
    expect(localInputFor(at!)).toBe(local);
  });

  it('drops the seconds and adds the offset', () => {
    const inAnHour = toInstant(localInput(60 * 60 * 1000, now))!;
    expect(new Date(inAnHour).getTime()).toBe(new Date('2026-12-04T11:15:00Z').getTime());
  });

  it('refuses an empty, malformed or past time', () => {
    expect(toInstant('')).toBeNull();
    expect(toInstant('tomorrow')).toBeNull();
    expect(scheduleProblem('', now)).toBe('Choose a date and time.');
    expect(scheduleProblem(localInput(-60 * 60 * 1000, now), now)).toBe(
      'Choose a time in the future.'
    );
    expect(scheduleProblem(localInput(5 * 60 * 1000, now), now)).toBeNull();
  });

  it('shows nothing for an instant it cannot read', () => {
    expect(localInputFor('not a date')).toBe('');
  });
});
