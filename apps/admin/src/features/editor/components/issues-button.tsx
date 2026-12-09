'use client';

import { useRef, useState } from 'react';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { issuesTitle } from '../issue-toast';
import type { Issue } from '../issues';

/**
 * "3 to fix" in the editor's header while a failed save's problems remain (it goes once they are
 * fixed): opens the list of them, in screen order, each where it is and what is wrong; choosing
 * one takes the editor to it.
 */
export function IssuesButton({
  issues,
  onShow
}: {
  issues: readonly Issue[];
  onShow: (issue: Issue) => void;
}) {
  const [open, setOpen] = useState(false);
  // A problem was chosen: the field gets the focus, not the button the list closes back to.
  const chosen = useRef(false);
  if (!issues.length) return null;
  const fields = new Set(issues.map((issue) => issue.path)).size;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) chosen.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive'
          />
        }
      >
        <Icons.alertCircle className='size-4' aria-hidden='true' />
        {fields} to fix
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 gap-1 p-1.5' finalFocus={() => !chosen.current}>
        <p className='text-muted-foreground px-2 pt-1 pb-1 text-xs'>
          {issuesTitle(issues)} Choose one to go to it.
        </p>
        <ul className='grid max-h-80 gap-0.5 overflow-y-auto'>
          {issues.map((issue) => (
            <li key={`${issue.path}\n${issue.message}`}>
              <button
                type='button'
                className='hover:bg-accent focus-visible:bg-accent grid w-full gap-0.5 rounded-md px-2 py-1.5 text-left outline-none'
                onClick={() => {
                  chosen.current = true;
                  setOpen(false);
                  onShow(issue);
                }}
              >
                <span className='text-sm font-medium'>{issue.label}</span>
                <span className='text-destructive text-xs'>{issue.message}</span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
