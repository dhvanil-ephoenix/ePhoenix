import { describe, expect, it } from 'vitest';
import { inviteSchema, passwordSchema } from './schema';

describe('user schemas', () => {
  it('accepts an invite for an editor or an owner', () => {
    expect(inviteSchema.safeParse({ email: 'a@example.com', role: 'editor' }).success).toBe(true);
    expect(inviteSchema.safeParse({ email: 'a@example.com', role: 'admin' }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: 'nope', role: 'owner' }).success).toBe(false);
  });

  it('checks password length and confirmation', () => {
    expect(passwordSchema.safeParse({ password: 'short', confirm: 'short' }).success).toBe(false);
    expect(
      passwordSchema.safeParse({ password: 'long enough 1', confirm: 'different 12' }).success
    ).toBe(false);
    expect(
      passwordSchema.safeParse({ password: 'long enough 1', confirm: 'long enough 1' }).success
    ).toBe(true);
  });

  it('takes the current password, which is optional for a first password', () => {
    const value = { password: 'long enough 1', confirm: 'long enough 1' };
    expect(passwordSchema.parse({ ...value, currentPassword: 'old password' })).toEqual({
      ...value,
      currentPassword: 'old password'
    });
    expect(passwordSchema.safeParse({ ...value, currentPassword: '' }).success).toBe(true);
    expect(passwordSchema.safeParse(value).success).toBe(true);
    expect(passwordSchema.safeParse({ ...value, currentPassword: 'x'.repeat(73) }).success).toBe(
      false
    );
    expect(passwordSchema.safeParse({ ...value, currentPassword: 42 }).success).toBe(false);
  });
});
