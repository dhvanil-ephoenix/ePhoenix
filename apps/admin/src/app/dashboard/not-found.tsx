import Link from 'next/link';
import { EmptyState } from '@/components/app/empty-state';
import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';

/** A record or page that does not exist (any longer), inside the shell. */
export default function DashboardNotFound() {
  return (
    <div className='flex flex-1 items-center justify-center px-4 py-10 md:px-6'>
      <EmptyState
        icon={Icons.search}
        framed={false}
        className='max-w-md'
        title='Nothing here'
        description='It may have been deleted, or the link is wrong. Deleted items can be restored from Changes.'
        action={
          <div className='flex flex-wrap justify-center gap-2'>
            <Link href='/dashboard/overview' className={buttonVariants()}>
              Go to Overview
            </Link>
            <Link href='/dashboard/changes' className={buttonVariants({ variant: 'outline' })}>
              Open Changes
            </Link>
          </div>
        }
      />
    </div>
  );
}
