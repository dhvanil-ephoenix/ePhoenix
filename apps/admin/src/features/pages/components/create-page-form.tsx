'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAppForm } from '@/lib/form';
import { pagePathSchema } from '@ephoenix/content';
import { z } from 'zod';
import { createPage } from '../actions';

const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  path: pagePathSchema
});

/** Title and path, then the new page's editor. `stacked` lays it out for a dialog. */
export function CreatePageForm({ stacked = false }: { stacked?: boolean }) {
  const router = useRouter();
  const form = useAppForm({
    defaultValues: { title: '', path: '/' },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const res = await createPage(value);
      if (!res.ok) return void toast.error(res.error);
      toast.success('Page created as a draft.');
      router.push(`/dashboard/pages/${res.data}`);
    }
  });
  return (
    <form
      noValidate
      className={
        stacked ? 'grid gap-4' : 'grid max-w-2xl gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end'
      }
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name='title'
        children={(field) => <field.TextField label='Title' required />}
      />
      <form.AppField
        name='path'
        children={(field) => <field.TextField label='Path' required placeholder='/about' />}
      />
      <div className={stacked ? 'flex justify-end' : undefined}>
        <form.AppForm>
          <form.SubmitButton>Create page</form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
