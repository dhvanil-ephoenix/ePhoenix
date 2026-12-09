'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { LoadingButton } from '@/components/ui/loading-button';
import { approveAgent, denyAgent } from '@/features/agents/actions';
import { CapabilityCheckboxes } from '@/features/agents/components/capability-checkboxes';
import { abilityLines, type Capability } from '@/features/agents/permissions';
import { consentFormSchema } from '@/features/agents/schema';
import { useAppForm } from '@/lib/form';

/** The agent's name, its permissions, the plain-language summary, and Approve / Deny. */
export function ConsentForm({
  authorizationId,
  defaultName
}: {
  authorizationId: string;
  /** The name the AI app registered with; the admin can change it to tell agents apart. */
  defaultName: string;
}) {
  const [denying, startDeny] = useTransition();
  const [leaving, setLeaving] = useState(false);

  const form = useAppForm({
    defaultValues: { name: defaultName, capabilities: ['draft'] as Capability[] },
    validators: { onSubmit: consentFormSchema },
    onSubmit: async ({ value }) => {
      const res = await approveAgent({
        authorizationId,
        name: value.name,
        capabilities: value.capabilities
      });
      if (!res.ok) return void toast.error(res.error);
      setLeaving(true);
      window.location.assign(res.data);
    }
  });

  const deny = () =>
    startDeny(async () => {
      const res = await denyAgent(authorizationId);
      if (!res.ok) return void toast.error(res.error);
      setLeaving(true);
      window.location.assign(res.data);
    });

  return (
    <form
      noValidate
      className='grid gap-6'
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name='name'
        children={(field) => (
          <field.TextField
            label='Name this agent'
            description='Shown on the AI agents page and in the history, so you can tell agents apart (for example "Claude Code on my laptop").'
            autoComplete='off'
            required
          />
        )}
      />
      <form.Field
        name='capabilities'
        children={(field) => (
          <>
            <CapabilityCheckboxes
              id='consent'
              value={field.state.value}
              onChange={field.handleChange}
              disabled={leaving}
            />
            <div className='bg-muted/50 rounded-md border p-3 text-sm'>
              <p className='font-medium'>This agent will be able to:</p>
              <ul className='mt-1 list-disc pl-5'>
                {abilityLines(field.state.value).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </>
        )}
      />
      <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
        <form.Subscribe
          selector={(s) => s.isSubmitting}
          children={(submitting) => (
            <LoadingButton
              type='button'
              variant='outline'
              loading={denying}
              disabled={submitting || leaving}
              onClick={deny}
            >
              Deny
            </LoadingButton>
          )}
        />
        <form.AppForm>
          <form.SubmitButton disabled={denying || leaving}>Approve</form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
