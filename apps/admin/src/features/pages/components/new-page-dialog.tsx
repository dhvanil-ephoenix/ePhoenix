'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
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
import { CreatePageForm } from './create-page-form';

/**
 * "New page": a page needs its address before it exists, so it starts in a small dialog (title and
 * path) and then opens in the editor. `defaultOpen` comes from ?new=1 (the New… menu, ⌘K).
 */
export function NewPageDialog({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Closing drops ?new=1, so a refresh doesn't open it again.
        if (!next && defaultOpen) router.replace(pathname, { scroll: false });
      }}
    >
      <DialogTrigger render={<Button />}>
        <Icons.add />
        New page
      </DialogTrigger>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>New page</DialogTitle>
          <DialogDescription>
            It starts as a draft. The path is its address on the site, like /about.
          </DialogDescription>
        </DialogHeader>
        <CreatePageForm stacked />
      </DialogContent>
    </Dialog>
  );
}
