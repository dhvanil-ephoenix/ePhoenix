import Link from 'next/link';
import { EmptyState } from '@/components/app/empty-state';
import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';

/** An address the admin does not have. */
export default function NotFound() {
  return (
    <main className='flex min-h-svh items-center justify-center p-6'>
      <EmptyState
        icon={Icons.search}
        framed={false}
        className='max-w-md'
        title='Page not found'
        description='This address is not part of the admin. It may have moved, or the link is wrong.'
        action={
          <Link href='/dashboard/overview' className={buttonVariants()}>
            Go to Overview
          </Link>
        }
      />
    </main>
  );
}
