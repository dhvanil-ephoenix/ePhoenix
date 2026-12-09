import { z } from 'zod';

export const roleSchema = z.enum(['owner', 'editor'], { error: 'Role is owner or editor.' });

export const inviteSchema = z.object({
  email: z.email('Enter a valid email'),
  role: roleSchema
});
export type InviteInput = z.infer<typeof inviteSchema>;

/** Shown on the current-password field when Supabase refuses the change. */
export const CURRENT_PASSWORD_REQUIRED = 'Enter your current password';
export const CURRENT_PASSWORD_INVALID = "That isn't your current password";

export const passwordSchema = z
  .object({
    /**
     * Required by Supabase for a normal sign-in session (require_current_password). Optional here:
     * an invited admin setting a first password has none, and their invite session is exempt.
     */
    currentPassword: z.string().max(72, 'Use at most 72 characters').optional(),
    password: z.string().min(10, 'Use at least 10 characters').max(72, 'Use at most 72 characters'),
    confirm: z.string()
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    error: 'The passwords do not match'
  });
export type PasswordInput = z.infer<typeof passwordSchema>;
