'use client';

import { diffPayload, type DiffChange, type DiffEntry } from '@ephoenix/content';
import { useMemo } from 'react';
import { Icons, type Icon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import type { EditableKind } from '@/features/publishing/entities';
import { describePath, summarizeValue, type Names } from '@/features/history/labels';
import { cn } from '@/lib/utils';

const CHANGES: Record<
  DiffChange,
  { label: string; icon: Icon; variant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  added: { label: 'Added', icon: Icons.add, variant: 'default' },
  removed: { label: 'Removed', icon: Icons.minus, variant: 'destructive' },
  changed: { label: 'Changed', icon: Icons.edit, variant: 'secondary' },
  moved: { label: 'Moved', icon: Icons.chevronsUpDown, variant: 'outline' }
};

interface Row {
  key: string;
  label: string;
  change: DiffChange;
  before: string | null;
  after: string | null;
}

/**
 * Two saved versions of one item side by side: one row per change (diffPayload), named the way
 * the editor names it, with readable before and after values.
 */
export function CompareView({
  kind,
  before,
  after,
  beforeLabel,
  afterLabel,
  names
}: {
  /** Null for an item with no editable definition (media). */
  kind: EditableKind | null;
  before: unknown;
  after: unknown;
  beforeLabel: string;
  afterLabel: string;
  /** Names of media and referenced rows by id (see lookupNames). */
  names?: Names;
}) {
  const rows = useMemo(
    () =>
      diffPayload(before, after).map((entry, i) =>
        toRow(kind, entry, before, after, i, names ?? {})
      ),
    [kind, before, after, names]
  );

  if (rows.length === 0) {
    return (
      <Card size='sm'>
        <CardContent className='text-muted-foreground flex items-center gap-2'>
          <Icons.check className='size-4' />
          No differences
        </CardContent>
      </Card>
    );
  }

  return (
    <Card size='sm' className='py-0'>
      <Table className='table-fixed'>
        <TableHeader>
          <TableRow>
            <TableHead className='w-[34%]'>What changed</TableHead>
            <TableHead className='w-[33%] whitespace-normal'>{beforeLabel}</TableHead>
            <TableHead className='w-[33%] whitespace-normal'>{afterLabel}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const change = CHANGES[row.change];
            const ChangeIcon = change.icon;
            return (
              <TableRow key={row.key}>
                <TableCell className='align-top whitespace-normal'>
                  <div className='grid gap-1'>
                    <span className='font-medium break-words'>{row.label}</span>
                    <Badge variant={change.variant}>
                      <ChangeIcon data-icon='inline-start' />
                      {change.label}
                    </Badge>
                  </div>
                </TableCell>
                <ValueCell value={row.before} struck={row.change === 'removed'} />
                <ValueCell value={row.after} />
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function ValueCell({ value, struck = false }: { value: string | null; struck?: boolean }) {
  return (
    <TableCell className='align-top whitespace-normal'>
      {value === null ? (
        <span className='text-muted-foreground'>—</span>
      ) : (
        <span
          className={cn(
            'line-clamp-6 break-words whitespace-pre-wrap',
            struck && 'text-muted-foreground line-through'
          )}
          title={value}
        >
          {value}
        </span>
      )}
    </TableCell>
  );
}

function toRow(
  kind: EditableKind | null,
  entry: DiffEntry,
  before: unknown,
  after: unknown,
  index: number,
  names: Names
): Row {
  // A removed part is only in the old version, so it is named from there.
  const { label, field } = describePath(
    kind,
    entry.path,
    entry.change === 'removed' ? before : after
  );
  const key = `${index}:${entry.change}`;
  if (entry.change === 'moved') {
    return {
      key,
      label,
      change: entry.change,
      before: `Position ${(entry.from ?? 0) + 1}`,
      after: `Position ${(entry.to ?? 0) + 1}`
    };
  }
  return {
    key,
    label,
    change: entry.change,
    before: entry.change === 'added' ? null : summarizeValue(entry.before, field, names),
    after: entry.change === 'removed' ? null : summarizeValue(entry.after, field, names)
  };
}
