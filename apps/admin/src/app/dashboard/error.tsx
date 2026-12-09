'use client';

import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/app/empty-state';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';

/** A page that failed to load, inside the shell: try again, or copy the details for a report. */
export default function DashboardError({
  error,
  reset,
  retry
}: {
  error: Error & { digest?: string };
  reset: () => void;
  /** Loads the page again from the server (newer Next.js); reset only redraws it. */
  retry?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    console.error(error);
  }, [error]);

  const copy = async () => {
    const details = [
      error.message || 'Unknown error',
      error.digest ? `Reference: ${error.digest}` : null,
      `Page: ${window.location.pathname}`,
      `Time: ${new Date().toISOString()}`
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className='flex flex-1 items-center justify-center px-4 py-10 md:px-6'>
      <EmptyState
        icon={Icons.warning}
        framed={false}
        className='max-w-md'
        title='This page could not load'
        description={
          error.digest
            ? `Something went wrong on our side (reference ${error.digest}). Try again, and if it keeps happening, copy the details for whoever looks after the site.`
            : 'Something went wrong. Try again, and if it keeps happening, copy the details for whoever looks after the site.'
        }
        action={
          <div className='flex flex-wrap justify-center gap-2'>
            <Button onClick={() => (retry ?? reset)()}>Try again</Button>
            <Button variant='outline' onClick={() => void copy()}>
              {copied ? <Icons.check /> : <Icons.copy />}
              {copied ? 'Copied' : 'Copy details'}
            </Button>
          </div>
        }
      />
    </div>
  );
}
