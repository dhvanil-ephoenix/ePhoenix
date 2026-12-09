'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useAppForm } from '@/lib/form';
import { formatDateTime } from '@/lib/format';
import {
  listAgentCalls,
  renameAgent,
  restoreAgent,
  revokeAgent,
  updateAgentCapabilities,
  type AgentCall
} from '../actions';
import { normalizeCapabilities } from '../permissions';
import { capabilityFormSchema, renameFormSchema } from '../schema';
import { CapabilityCheckboxes } from './capability-checkboxes';

type Props = {
  grantId: string;
  name: string;
  capabilities: string[];
  revoked: boolean;
  /** The signed-in user's own agent (only they can approve it again). */
  isOwn: boolean;
  /** Their own agent, or the viewer is an owner. */
  canManage: boolean;
};

export function AgentRowActions({ grantId, name, capabilities, revoked, isOwn, canManage }: Props) {
  const router = useRouter();
  const [dialog, setDialog] = useState<'edit' | 'rename' | 'revoke' | 'calls' | null>(null);
  const [pending, start] = useTransition();
  const [calls, setCalls] = useState<AgentCall[] | null>(null);

  const close = (open: boolean) => !open && setDialog(null);

  const openCalls = () => {
    setDialog('calls');
    setCalls(null);
    start(async () => {
      const res = await listAgentCalls(grantId);
      if (!res.ok) {
        toast.error(res.error);
        setDialog(null);
        return;
      }
      setCalls(res.data);
    });
  };

  const revoke = () =>
    start(async () => {
      const res = await revokeAgent(grantId);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${name} can no longer use the site.`);
      setDialog(null);
      router.refresh();
    });

  const restore = () =>
    start(async () => {
      const res = await restoreAgent(grantId);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${name} is approved again.`);
      router.refresh();
    });

  return (
    <div className='flex justify-end gap-1'>
      <Button size='sm' variant='ghost' disabled={pending} onClick={openCalls}>
        Calls
      </Button>
      {canManage && (
        <Button size='sm' variant='ghost' disabled={pending} onClick={() => setDialog('rename')}>
          Rename
        </Button>
      )}
      {canManage && !revoked && (
        <>
          <Button size='sm' variant='outline' disabled={pending} onClick={() => setDialog('edit')}>
            Edit
          </Button>
          <Button
            size='sm'
            variant='destructive'
            disabled={pending}
            onClick={() => setDialog('revoke')}
          >
            Revoke
          </Button>
        </>
      )}
      {isOwn && revoked && (
        <Button size='sm' variant='outline' disabled={pending} onClick={restore}>
          Approve again
        </Button>
      )}

      <Dialog open={dialog === 'rename'} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename {name}</DialogTitle>
            <DialogDescription>
              The name shows here and in the history, so you can tell agents apart.
            </DialogDescription>
          </DialogHeader>
          {dialog === 'rename' && (
            <RenameForm
              grantId={grantId}
              name={name}
              onDone={() => {
                setDialog(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'edit'} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permissions for {name}</DialogTitle>
            <DialogDescription>Changes apply from the agent&apos;s next call.</DialogDescription>
          </DialogHeader>
          {dialog === 'edit' && (
            <EditForm
              grantId={grantId}
              capabilities={capabilities}
              onDone={() => {
                setDialog(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === 'revoke'}
        onOpenChange={close}
        title={`Revoke ${name}?`}
        confirmLabel='Revoke'
        danger
        busy={pending}
        onConfirm={revoke}
      >
        It is blocked from its next call. Connecting it again needs a new approval.
      </ConfirmDialog>

      <Dialog open={dialog === 'calls'} onOpenChange={close}>
        <DialogContent className='sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Recent calls by {name}</DialogTitle>
            <DialogDescription>The last 20 tool calls, newest first.</DialogDescription>
          </DialogHeader>
          {calls === null ? (
            <p className='text-muted-foreground text-sm'>Loading…</p>
          ) : calls.length === 0 ? (
            <p className='text-muted-foreground text-sm'>No calls yet.</p>
          ) : (
            <div className='max-h-[60vh] overflow-auto rounded-md border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tool</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead className='text-right'>Time taken</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {calls.map((call) => (
                    <TableRow key={call.id}>
                      <TableCell className='font-mono text-xs'>{call.tool}</TableCell>
                      <TableCell className='max-w-64 whitespace-normal'>
                        {call.ok ? (
                          <Badge variant='secondary'>OK</Badge>
                        ) : (
                          <span className='text-destructive text-xs break-words'>
                            {call.error ?? 'Failed'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {call.ms === null ? '–' : `${call.ms} ms`}
                      </TableCell>
                      <TableCell className='whitespace-nowrap'>
                        {formatDateTime(call.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RenameForm({
  grantId,
  name,
  onDone
}: {
  grantId: string;
  name: string;
  onDone: () => void;
}) {
  const form = useAppForm({
    defaultValues: { name },
    validators: { onSubmit: renameFormSchema },
    onSubmit: async ({ value }) => {
      const res = await renameAgent({ grantId, name: value.name });
      if (!res.ok) return void toast.error(res.error);
      toast.success('Agent renamed.');
      onDone();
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
        name='name'
        children={(field) => <field.TextField label='Name' autoComplete='off' required />}
      />
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton>Save name</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}

function EditForm({
  grantId,
  capabilities,
  onDone
}: {
  grantId: string;
  capabilities: string[];
  onDone: () => void;
}) {
  const form = useAppForm({
    defaultValues: { capabilities: normalizeCapabilities(capabilities) },
    validators: { onSubmit: capabilityFormSchema },
    onSubmit: async ({ value }) => {
      const res = await updateAgentCapabilities({ grantId, capabilities: value.capabilities });
      if (!res.ok) return void toast.error(res.error);
      toast.success('Permissions saved.');
      onDone();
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
      <form.Field
        name='capabilities'
        children={(field) => (
          <CapabilityCheckboxes
            id={`edit-${grantId}`}
            value={field.state.value}
            onChange={field.handleChange}
          />
        )}
      />
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton>Save permissions</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
