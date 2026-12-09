'use client';

import { serpPreview } from '../serp';

/** A Google-style result for the page, updated as the fields change. */
export function SerpPreview(props: Parameters<typeof serpPreview>[0]) {
  const serp = serpPreview(props);
  return (
    <section aria-labelledby='serp-title' className='rounded-lg border p-4'>
      <h3 id='serp-title' className='mb-3 text-sm font-medium'>
        Search result preview
      </h3>
      <div className='max-w-xl'>
        <p className='text-muted-foreground truncate text-xs'>{serp.url}</p>
        <p className='truncate text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]'>
          {serp.title || 'Untitled'}
        </p>
        <p className='text-muted-foreground line-clamp-2 text-sm'>
          {serp.description || 'No description yet.'}
        </p>
      </div>
      {serp.warnings.length > 0 && (
        <ul className='marker:text-status-changed mt-3 list-disc pl-5 text-xs'>
          {serp.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
