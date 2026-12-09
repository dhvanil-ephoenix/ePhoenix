'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { useAppForm } from '@/lib/form';
import { inviteAdmin } from '../actions';
import { inviteSchema, type InviteInput } from '../schema';

/** "Invite someone": an email and a role, sent from a dialog. */
export function InviteDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Icons.add />
        Invite someone
      </DialogTrigger>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>
            They get an email with a link to set a password. Owners manage users and everything
            else; editors edit and publish content.
          </DialogDescription>
        </DialogHeader>
        <InviteForm onSent={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function InviteForm({ onSent }: { onSent?: () => void }) {
  const router = useRouter();
  const form = useAppForm({
    defaultValues: { email: '', role: 'editor' } as InviteInput,
    validators: { onSubmit: inviteSchema },
    onSubmit: async ({ value, formApi }) => {
      const res = await inviteAdmin(value);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Invitation sent to ${value.email}.`);
      formApi.reset();
      onSent?.();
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
      <form.AppField
        name='email'
        children={(field) => (
          <field.TextField label='Email' type='email' autoComplete='off' required />
        )}
      />
      <form.AppField
        name='role'
        children={(field) => (
          <field.SelectField
            label='Role'
            options={[
              { value: 'editor', label: 'Editor' },
              { value: 'owner', label: 'Owner' }
            ]}
          />
        )}
      />
      <div className='flex justify-end'>
        <form.AppForm>
          <form.SubmitButton>Send invite</form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
