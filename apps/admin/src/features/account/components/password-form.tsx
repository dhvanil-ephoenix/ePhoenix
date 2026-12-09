'use client';

import { toast } from 'sonner';
import { updatePassword } from '@/features/users/actions';
import {
  CURRENT_PASSWORD_INVALID,
  CURRENT_PASSWORD_REQUIRED,
  passwordSchema,
  type PasswordInput
} from '@/features/users/schema';
import { useAppForm } from '@/lib/form';

const CURRENT_PASSWORD_ERRORS = new Set([CURRENT_PASSWORD_REQUIRED, CURRENT_PASSWORD_INVALID]);

export function PasswordForm() {
  const form = useAppForm({
    defaultValues: { currentPassword: '', password: '', confirm: '' } as PasswordInput,
    validators: { onSubmit: passwordSchema },
    onSubmit: async ({ value, formApi }) => {
      const res = await updatePassword(value);
      if (!res.ok) {
        // A missing or wrong current password belongs on that field, not in a toast.
        if (CURRENT_PASSWORD_ERRORS.has(res.error)) {
          formApi.setFieldMeta('currentPassword', (meta) => ({
            ...meta,
            isTouched: true,
            errorMap: { ...meta.errorMap, onSubmit: res.error }
          }));
          return;
        }
        return void toast.error(res.error);
      }
      toast.success('Password updated.');
      formApi.reset();
    }
  });

  return (
    <form
      noValidate
      className='grid max-w-sm gap-4'
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name='currentPassword'
        children={(field) => (
          <field.TextField
            label='Current password'
            description='Leave it empty only when setting your first password from an invitation.'
            type='password'
            autoComplete='current-password'
          />
        )}
      />
      <form.AppField
        name='password'
        children={(field) => (
          <field.TextField
            label='New password'
            type='password'
            autoComplete='new-password'
            required
          />
        )}
      />
      <form.AppField
        name='confirm'
        children={(field) => (
          <field.TextField
            label='Repeat the password'
            type='password'
            autoComplete='new-password'
            required
          />
        )}
      />
      <form.AppForm>
        <form.SubmitButton>Save password</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
