'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { z } from 'zod';
import { useAppForm } from '@/lib/form';
import { updateLead } from '../actions';
import { LEAD_STATUSES, type LeadStatus } from '../filters';

const schema = z.object({ status: z.enum(LEAD_STATUSES), notes: z.string().max(5000) });

export function LeadForm({ id, status, notes }: { id: string; status: LeadStatus; notes: string }) {
  const router = useRouter();
  const form = useAppForm({
    defaultValues: { status, notes },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const res = await updateLead({ id, ...value });
      if (!res.ok) return void toast.error(res.error);
      toast.success('Lead updated.');
      router.refresh();
    }
  });
  return (
    <form
      noValidate
      className='grid max-w-xl gap-4'
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name='status'
        children={(field) => (
          <field.SelectField
            label='Status'
            options={LEAD_STATUSES.map((s) => ({
              value: s,
              label: s[0]!.toUpperCase() + s.slice(1)
            }))}
          />
        )}
      />
      <form.AppField
        name='notes'
        children={(field) => (
          <field.TextareaField label='Notes (only admins see these)' maxLength={5000} />
        )}
      />
      <form.AppForm>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
