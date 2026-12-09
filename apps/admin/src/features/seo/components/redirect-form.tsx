'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useAppForm } from '@/lib/form';
import { deleteRedirect, saveRedirect } from '../actions';

const PATH = /^\/(?!\/)[a-z0-9\-/]+$/;
const schema = z.object({
  source_path: z.string().trim().regex(PATH, 'Use a site path such as /old-page'),
  target_path: z
    .string()
    .trim()
    .regex(/^\/(?!\/)[a-z0-9\-/]*$/, 'Use a site path such as /new-page'),
  status: z.enum(['301', '308'])
});

export function RedirectForm() {
  const router = useRouter();
  const form = useAppForm({
    defaultValues: { source_path: '', target_path: '', status: '301' },
    validators: { onSubmit: schema },
    onSubmit: async ({ value, formApi }) => {
      const res = await saveRedirect({ ...value, status: Number(value.status) });
      if (!res.ok) return void toast.error(res.error);
      toast.success('Redirect published.');
      formApi.reset();
      router.refresh();
    }
  });
  return (
    <form
      noValidate
      className='grid gap-3 md:grid-cols-[1fr_1fr_10rem_auto] md:items-end'
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name='source_path'
        children={(f) => <f.TextField label='Old address' placeholder='/old-page' required />}
      />
      <form.AppField
        name='target_path'
        children={(f) => <f.TextField label='New address' placeholder='/new-page' required />}
      />
      <form.AppField
        name='status'
        children={(f) => (
          <f.SelectField
            label='Type'
            options={[
              { value: '301', label: '301 Moved' },
              { value: '308', label: '308 Moved (keeps method)' }
            ]}
          />
        )}
      />
      <form.AppForm>
        <form.SubmitButton>Add redirect</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

/** Deletes a redirect after asking: old links to that address stop leading anywhere. */
export function DeleteRedirectButton({ source }: { source: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        size='sm'
        variant='ghost'
        disabled={pending}
        aria-label={`Delete the redirect from ${source}`}
        onClick={() => setAsking(true)}
      >
        Delete
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Delete the redirect from ${source}?`}
        confirmLabel='Delete'
        danger
        busy={pending}
        onConfirm={() =>
          start(async () => {
            const res = await deleteRedirect(source);
            if (!res.ok) toast.error(res.error);
            else toast.success('Redirect removed.');
            router.refresh();
          })
        }
      >
        Links and bookmarks to {source} stop leading anywhere, unless a page takes that address. It
        can be restored from Changes.
      </ConfirmDialog>
    </>
  );
}
