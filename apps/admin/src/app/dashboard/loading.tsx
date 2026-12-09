import { Skeleton } from '@/components/ui/skeleton';

/** Shown inside the shell while a dashboard page loads: a header and a list's rows. */
export default function DashboardLoading() {
  return (
    <div
      role='status'
      aria-label='Loading'
      className='flex w-full flex-1 flex-col gap-6 px-4 pt-4 pb-10 md:px-6 md:pt-6'
    >
      <div className='grid gap-2'>
        <Skeleton className='h-6 w-48' />
        <Skeleton className='h-4 w-80 max-w-full' />
      </div>
      <div className='grid gap-2'>
        <Skeleton className='h-8 w-full max-w-sm' />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className='h-10 w-full' />
        ))}
      </div>
    </div>
  );
}
