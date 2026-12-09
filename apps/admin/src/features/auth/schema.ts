import { z } from 'zod';

export const signInSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password')
});

export type SignInInput = z.infer<typeof signInSchema>;

/** One message for every sign-in failure, so the form never reveals which emails exist. */
export const SIGN_IN_ERROR = 'Incorrect email or password.';
