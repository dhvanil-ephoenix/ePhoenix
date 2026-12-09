'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { removeAdmin, setRole } from '../actions';

/** A user's ⋯ menu: change their role or remove their access, each asked first. */
export function AdminRowActions({
  userId,
  email,
  role,
  isSelf
}: {
  userId: string;
  email: string;
  role: 'owner' | 'editor';
  isSelf: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<'role' | 'remove' | null>(null);
  const run = (fn: () => ReturnType<typeof setRole>, success: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else toast.success(success);
      router.refresh();
    });

  const other = role === 'owner' ? 'editor' : 'owner';
  const who = isSelf ? 'you' : email;
  return (
    <div className='flex justify-end'>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={`Actions for ${email}`}
              disabled={pending}
            />
          }
        >
          <Icons.ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-48'>
          <DropdownMenuItem onClick={() => setAsking('role')}>
            <Icons.users />
            Make {other}
          </DropdownMenuItem>
          {isSelf ? null : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant='destructive' onClick={() => setAsking('remove')}>
                <Icons.trash />
                Remove
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={asking === 'role'}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Make ${who} ${other === 'owner' ? 'an owner' : 'an editor'}?`}
        confirmLabel={`Make ${other}`}
        busy={pending}
        onConfirm={() => run(() => setRole(userId, other), `Role changed to ${other}`)}
      >
        {other === 'owner'
          ? 'Owners manage users and every setting, as well as the content.'
          : `Editors edit and publish content, but cannot manage users.${isSelf ? ' You would lose access to this page.' : ''}`}
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === 'remove'}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Remove ${email}?`}
        confirmLabel='Remove'
        danger
        busy={pending}
        onConfirm={() => run(() => removeAdmin(userId), 'Access removed')}
      >
        They can no longer sign in to the admin. Their past changes stay in the history.
      </ConfirmDialog>
    </div>
  );
}
