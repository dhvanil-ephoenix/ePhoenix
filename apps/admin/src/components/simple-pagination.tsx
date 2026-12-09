import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Previous / next links over a page number kept in the URL. */
export function SimplePagination({
  page,
  pageCount,
  href
}: {
  page: number;
  pageCount: number;
  href: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label='Pagination' className='flex items-center justify-between gap-2 pt-4 text-sm'>
      <span className='text-muted-foreground'>
        Page {page} of {pageCount}
      </span>
      <div className='flex gap-2'>
        {page > 1 ? (
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={<Link href={href(page - 1)} aria-label='Previous page' />}
          >
            Previous
          </Button>
        ) : (
          <Button variant='outline' size='sm' disabled>
            Previous
          </Button>
        )}
        {page < pageCount ? (
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={<Link href={href(page + 1)} aria-label='Next page' />}
          >
            Next
          </Button>
        ) : (
          <Button variant='outline' size='sm' disabled>
            Next
          </Button>
        )}
      </div>
    </nav>
  );
}
