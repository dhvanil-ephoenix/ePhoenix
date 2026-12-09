'use server';

import { createClient } from '@/lib/supabase/server';
import { SIGN_IN_ERROR, signInSchema, type SignInInput } from './schema';

// A 'use server' module may export async functions only.
export async function signIn(input: SignInInput): Promise<{ error: string } | undefined> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { error: SIGN_IN_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: SIGN_IN_ERROR };
  return undefined;
}
