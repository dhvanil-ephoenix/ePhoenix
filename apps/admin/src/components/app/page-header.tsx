import type { ReactNode } from 'react';

/**
 * A page's title (the page's one <h1>), what the page is for, the page's own actions on the right
 * and, under them, its tabs when it has some.
 */
export function PageHeader({
  title,
  description,
  actions,
  tabs
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tabs?: ReactNode;
}) {
  return (
    <div className='mb-5 grid gap-4'>
      <div className='flex flex-wrap items-start justify-between gap-x-6 gap-y-3'>
        <div className='min-w-0'>
          <h1 className='text-xl font-semibold tracking-tight'>{title}</h1>
          {description ? (
            <p className='text-muted-foreground mt-1 max-w-prose text-sm'>{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className='flex shrink-0 flex-wrap items-center gap-2'>{actions}</div>
        ) : null}
      </div>
      {tabs}
    </div>
  );
}
