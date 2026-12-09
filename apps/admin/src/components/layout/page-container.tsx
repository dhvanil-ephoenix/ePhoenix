import type { ReactNode } from 'react';
import { BreadcrumbTitle } from '@/components/app/breadcrumb-title';
import { PageHeader } from '@/components/app/page-header';
import { cn } from '@/lib/utils';

/**
 * Every dashboard page's frame: the same padding everywhere, and the page's header (its <h1>,
 * what the page is for, its actions and tabs). Lists use the full width; settings-like pages
 * (`width='form'`) keep to a readable column. A record's page passes `breadcrumb`, its title, so
 * the trail names the record instead of "Edit".
 */
export default function PageContainer({
  children,
  pageTitle,
  pageDescription,
  pageHeaderAction,
  pageTabs,
  breadcrumb,
  width = 'full'
}: {
  children: ReactNode;
  pageTitle?: string;
  pageDescription?: ReactNode;
  pageHeaderAction?: ReactNode;
  pageTabs?: ReactNode;
  breadcrumb?: string;
  width?: 'full' | 'form';
}) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full flex-1 flex-col px-4 pt-4 pb-10 md:px-6 md:pt-6',
        width === 'form' && 'max-w-3xl'
      )}
    >
      {breadcrumb ? <BreadcrumbTitle title={breadcrumb} /> : null}
      {pageTitle ? (
        <PageHeader
          title={pageTitle}
          description={pageDescription}
          actions={pageHeaderAction}
          tabs={pageTabs}
        />
      ) : pageHeaderAction ? (
        <div className='mb-5 flex justify-end gap-2'>{pageHeaderAction}</div>
      ) : null}
      {children}
    </div>
  );
}
