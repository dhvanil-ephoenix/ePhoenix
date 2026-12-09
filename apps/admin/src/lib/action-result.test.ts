import { describe, expect, it, vi } from 'vitest';
import { ActionError, errorMessage, runAction } from './action-result';

describe('errorMessage', () => {
  it('shows the message of the errors our RPCs raise for editors', () => {
    expect(
      errorMessage({ code: 'P0422', message: 'Pick a time at least a minute from now.' })
    ).toBe('Pick a time at least a minute from now.');
    expect(errorMessage({ code: 'P0409', message: 'This change is already published.' })).toBe(
      'This change is already published.'
    );
  });

  it('hides internal errors', () => {
    expect(errorMessage({ code: 'XX000', message: 'internal detail' })).toBe(
      'Something went wrong. Please try again.'
    );
    expect(errorMessage(new Error('stack trace'))).toBe('Something went wrong. Please try again.');
  });

  it('turns permission errors into a plain sentence', () => {
    expect(errorMessage({ code: '42501', message: 'permission denied for table x' })).toBe(
      'You do not have permission to do that.'
    );
  });

  it('shows ActionError messages', () => {
    expect(errorMessage(new ActionError('Choose a file first.'))).toBe('Choose a file first.');
  });
});

describe('runAction', () => {
  it('wraps the result', async () => {
    await expect(runAction(async () => 3)).resolves.toEqual({ ok: true, data: 3 });
  });

  it('returns the readable error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      runAction(async () => {
        throw new ActionError('Nope.');
      })
    ).resolves.toEqual({ ok: false, error: 'Nope.' });
  });

  it('rethrows Next.js control-flow errors', async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;/login' });
    await expect(
      runAction(async () => {
        throw redirect;
      })
    ).rejects.toBe(redirect);
  });
});
