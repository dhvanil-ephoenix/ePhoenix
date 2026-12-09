'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin, requireOwner } from '@/lib/auth';
import { createServiceClient } from '@/lib/supabase/service';
import {
  CURRENT_PASSWORD_INVALID,
  CURRENT_PASSWORD_REQUIRED,
  inviteSchema,
  passwordSchema,
  roleSchema
} from './schema';

const userIdSchema = z.uuid();

/**
 * Owner only. Sends an invitation email (the account is created by Supabase
 * Auth) and grants the role. An email that already has an account just gets
 * the role.
 */
export async function inviteAdmin(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = inviteSchema.safeParse(input);
    if (!parsed.success)
      throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid invite.');
    const { email, role } = parsed.data;
    const { supabase } = await requireOwner();

    // The invite email links to /auth/confirm (see packages/db/supabase/templates/invite.html).
    const { data, error } = await createServiceClient().auth.admin.inviteUserByEmail(email);

    if (error && error.code !== 'email_exists') {
      throw new ActionError(`Could not send the invitation: ${error.message}`);
    }
    const granted = data?.user
      ? await supabase.rpc('set_admin_role', { p_user_id: data.user.id, p_role: role })
      : await supabase.rpc('set_admin_role_by_email', { p_email: email, p_role: role });
    if (granted.error) throw granted.error;
    revalidatePath('/dashboard/users');
    return undefined;
  });
}

/** Owner only. The last owner can't be demoted (the database refuses). */
export async function setRole(userId: string, role: string): Promise<ActionResult> {
  return runAction(async () => {
    const id = userIdSchema.safeParse(userId);
    const parsedRole = roleSchema.safeParse(role);
    if (!id.success || !parsedRole.success) throw new ActionError('Invalid user or role.');
    const { supabase } = await requireOwner();
    const { error } = await supabase.rpc('set_admin_role', {
      p_user_id: id.data,
      p_role: parsedRole.data
    });
    if (error) throw error;
    revalidatePath('/dashboard/users');
    return undefined;
  });
}

/** Owner only. Removes admin access; the account itself stays. */
export async function removeAdmin(userId: string): Promise<ActionResult> {
  return runAction(async () => {
    const id = userIdSchema.safeParse(userId);
    if (!id.success) throw new ActionError('Invalid user.');
    const { supabase, user } = await requireOwner();
    if (id.data === user.id) throw new ActionError('You cannot remove yourself.');
    const { error } = await supabase.rpc('remove_admin', { p_user_id: id.data });
    if (error) throw error;
    revalidatePath('/dashboard/users');
    return undefined;
  });
}

/**
 * Any admin: sets their own password (also how invited admins finish signing up). Supabase asks
 * for the current password on a normal sign-in session; an invite session is exempt. When it is
 * missing or wrong, the action fails with CURRENT_PASSWORD_REQUIRED / CURRENT_PASSWORD_INVALID,
 * which the form shows on the current-password field.
 */
export async function updatePassword(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = passwordSchema.safeParse(input);
    if (!parsed.success)
      throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid password.');
    const { supabase } = await requireAdmin();
    const current = parsed.data.currentPassword || undefined;
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
      ...(current ? { current_password: current } : {})
    });
    if (error?.code === 'current_password_required')
      throw new ActionError(CURRENT_PASSWORD_REQUIRED);
    if (error?.code === 'current_password_invalid') throw new ActionError(CURRENT_PASSWORD_INVALID);
    if (error) throw new ActionError(`Could not update the password: ${error.message}`);
    return undefined;
  });
}
