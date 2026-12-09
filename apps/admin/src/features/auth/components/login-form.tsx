'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAppForm } from '@/lib/form';
import { safeRedirectPath } from '@/lib/safe-path';
import { signIn } from '../actions';
import { signInSchema } from '../schema';

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>(notice);

  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: signInSchema },
    onSubmit: async ({ value }) => {
      setError(undefined);
      const result = await signIn(value);
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.replace(safeRedirectPath(next, '/dashboard'));
      router.refresh();
    }
  });

  return (
    <form
      noValidate
      className='grid gap-4'
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      {error && (
        <Alert variant='destructive'>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <form.AppField
        name='email'
        children={(field) => (
          <field.TextField label='Email' type='email' autoComplete='email' required />
        )}
      />
      <form.AppField
        name='password'
        children={(field) => (
          <field.TextField
            label='Password'
            type='password'
            autoComplete='current-password'
            required
          />
        )}
      />
      <form.AppForm>
        <form.SubmitButton className='w-full'>Sign in</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
