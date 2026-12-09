'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { formatDateTime, timeAgo } from '@/lib/format';
import type { LeadStatus } from '../filters';
import { LeadDetails, type Lead } from './lead-details';
import { LeadForm } from './lead-form';

/**
 * The leads, newest first. A row opens the lead in a side sheet (details and follow-up) so the
 * list stays where it was; the name links to the lead's own page.
 */
export function LeadsTable({ leads, now }: { leads: Lead[]; now: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // The lead from the latest render, so the sheet shows a saved status at once.
  const lead = leads.find((l) => l.id === openId) ?? null;
  const nowDate = new Date(now);

  return (
    <>
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead>Name</TableHead>
              <TableHead className='hidden md:table-cell'>Company</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className='hidden lg:table-cell'>From</TableHead>
              <TableHead>Received</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.id === openId ? 'selected' : undefined}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a, button')) return;
                  setOpenId(row.id);
                }}
                className='cursor-pointer'
              >
                <TableCell className='max-w-0 w-full'>
                  <Link
                    href={`/dashboard/leads/${row.id}`}
                    onClick={(e) => {
                      // A plain click opens the sheet; ⌘/Ctrl-click still opens the page.
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                      e.preventDefault();
                      setOpenId(row.id);
                    }}
                    className={row.status === 'new' ? 'font-semibold' : 'font-medium'}
                  >
                    {row.full_name}
                  </Link>
                  <div className='text-muted-foreground truncate text-xs'>{row.email}</div>
                </TableCell>
                <TableCell className='hidden md:table-cell'>{row.company}</TableCell>
                <TableCell>
                  <Badge
                    variant={row.status === 'new' ? 'default' : 'secondary'}
                    className='capitalize'
                  >
                    {row.status}
                  </Badge>
                </TableCell>
                <TableCell className='text-muted-foreground hidden font-mono text-xs lg:table-cell'>
                  {row.source_path}
                </TableCell>
                <TableCell
                  className='text-muted-foreground whitespace-nowrap'
                  title={formatDateTime(row.created_at)}
                >
                  {timeAgo(row.created_at, nowDate)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Sheet open={lead !== null} onOpenChange={(open) => !open && setOpenId(null)}>
        <SheetContent className='w-full gap-0 overflow-y-auto sm:max-w-md'>
          {lead ? (
            <>
              <SheetHeader className='border-b'>
                <SheetTitle>{lead.full_name}</SheetTitle>
                <SheetDescription>A form submission from the site.</SheetDescription>
              </SheetHeader>
              <div className='grid gap-6 p-4'>
                <LeadDetails lead={lead} />
                <section aria-label='Follow-up' className='grid gap-3'>
                  <h3 className='text-sm font-medium'>Follow-up</h3>
                  <LeadForm
                    key={`${lead.id}:${lead.status}:${lead.notes ?? ''}`}
                    id={lead.id}
                    status={lead.status as LeadStatus}
                    notes={lead.notes ?? ''}
                  />
                </section>
                <Link
                  href={`/dashboard/leads/${lead.id}`}
                  className={buttonVariants({
                    variant: 'outline',
                    className: 'justify-self-start'
                  })}
                >
                  <Icons.openExternal />
                  Open the full page
                </Link>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
