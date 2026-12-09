'use client';
import Link from 'next/link';
import { Fragment } from 'react';
import { Icons } from '@/components/icons';
import { useBreadcrumbs } from '@/hooks/use-breadcrumbs';
import type { NavGroup } from '@/types';

/** Where you are: each step links back up; on phones only the last one shows. */
export function Breadcrumbs({ navGroups }: { navGroups?: NavGroup[] }) {
  const items = useBreadcrumbs(navGroups);
  if (items.length === 0) return null;
  const last = items.length - 1;

  return (
    <nav aria-label='Breadcrumb' className='min-w-0'>
      <ol className='flex min-w-0 items-center gap-1 text-sm'>
        {items.map((item, index) => (
          <Fragment key={item.link}>
            {index < last ? (
              <li className='hidden items-center gap-1 md:flex'>
                <Link
                  href={item.link}
                  className='text-muted-foreground hover:text-foreground hover:bg-muted rounded-md px-1.5 py-0.5 transition-colors'
                >
                  {item.title}
                </Link>
                <Icons.chevronRight
                  className='text-muted-foreground/60 size-3.5'
                  aria-hidden='true'
                />
              </li>
            ) : (
              <li className='truncate px-1.5 font-medium' aria-current='page'>
                {item.title}
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
