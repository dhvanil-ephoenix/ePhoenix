import type { Tables } from '@ephoenix/db';
import { formatDateTime } from '@/lib/format';

export type Lead = Tables<'leads'>;

/**
 * What a lead sent: how to reach them, where from, and their message. Visitors wrote it, so it is
 * shown as text only.
 */
export function LeadDetails({ lead }: { lead: Lead }) {
  const utm = Object.entries((lead.utm ?? {}) as Record<string, string>);
  const rows: [string, string | null][] = [
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Company', lead.company],
    ['Sent from', lead.source_path],
    ['Received', formatDateTime(lead.created_at)],
    ['Marketing emails', lead.agree_marketing ? 'Agreed' : 'Not agreed'],
    ...utm.map(([k, v]) => [k, v] as [string, string])
  ];
  return (
    <div className='grid gap-4'>
      <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm'>
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className='contents'>
              <dt className='text-muted-foreground'>{k}</dt>
              <dd className='break-all'>
                {k === 'Email' ? (
                  <a className='underline' href={`mailto:${v}`}>
                    {v}
                  </a>
                ) : (
                  v
                )}
              </dd>
            </div>
          ))}
      </dl>
      {lead.details ? (
        <p className='bg-muted/40 rounded-md border p-3 text-sm whitespace-pre-wrap'>
          {lead.details}
        </p>
      ) : null}
    </div>
  );
}
