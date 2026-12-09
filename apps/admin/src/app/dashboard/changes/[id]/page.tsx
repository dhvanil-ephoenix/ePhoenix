import { diffPayload } from '@ephoenix/content';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { lookupNames } from '@/features/history/actions';
import { CompareView } from '@/features/history/components/compare-view';
import { RevertButtons } from '@/features/history/components/history-panel';
import { getChangeset, getVersion, type Changeset, type Version } from '@/features/history/core';
import {
  CHANGESET_STATUS,
  contentAfter,
  entityName,
  eventLabel,
  mergeNameRequests,
  namesWanted,
  timeAgo
} from '@/features/history/labels';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Changeset' };

export default async function ChangesetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();

  let changeset: Changeset;
  try {
    changeset = await getChangeset(supabase, id);
  } catch (error) {
    if ((error as { code?: unknown })?.code === 'P0404') notFound();
    throw error;
  }

  const items = await Promise.all(
    changeset.items.map(async (item) => {
      const [before, after] = await Promise.all([
        item.before_revision_id ? getVersion(supabase, item.before_revision_id) : null,
        getVersion(supabase, item.after_revision_id)
      ]);
      const entity = entityName(item.entity_type, item.entity_key, item.label);
      const b = contentAfter(before);
      const a = contentAfter(after);
      return {
        item,
        entity,
        before,
        after,
        b,
        a,
        wanted: namesWanted(entity.kind, diffPayload(b, a), b, a)
      };
    })
  );
  const request = mergeNameRequests(items.map((i) => i.wanted));
  const names = request.media.length || request.refs.length ? await lookupNames(request) : null;
  const now = new Date();

  return (
    <PageContainer
      pageTitle={changeset.title}
      breadcrumb={changeset.title}
      pageDescription={`${changeset.created_by_name ?? 'someone'} · ${formatDateTime(changeset.created_at)} (${timeAgo(changeset.created_at, now)})`}
      pageHeaderAction={
        changeset.status === 'reverted' ? undefined : (
          <RevertButtons changesetId={changeset.id} title={changeset.title} />
        )
      }
    >
      <div className='mb-6 flex flex-wrap items-center gap-2 text-sm'>
        <Badge variant={changeset.status === 'reverted' ? 'outline' : 'secondary'}>
          {CHANGESET_STATUS[changeset.status] ?? changeset.status}
        </Badge>
        <span className='text-muted-foreground'>
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
        {changeset.reverted_by && (
          <Link
            href={`/dashboard/changes/${changeset.reverted_by}`}
            className='underline-offset-4 hover:underline'
          >
            See the revert
          </Link>
        )}
        {changeset.reverts && (
          <Link
            href={`/dashboard/changes/${changeset.reverts}`}
            className='underline-offset-4 hover:underline'
          >
            See the changeset this reverts
          </Link>
        )}
        <Link
          href='/dashboard/changes'
          className='text-muted-foreground ml-auto underline-offset-4 hover:underline'
        >
          All changes
        </Link>
      </div>

      {items.length === 0 ? (
        <p className='text-muted-foreground text-sm'>This changeset has no changes yet.</p>
      ) : (
        <ol className='grid gap-4'>
          {items.map(({ item, entity, before, after, b, a }) => (
            <li key={`${item.entity_type}:${item.entity_key}`}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    {entity.href ? (
                      <Link href={entity.href} className='underline-offset-4 hover:underline'>
                        {entity.text}
                      </Link>
                    ) : (
                      entity.text
                    )}
                  </CardTitle>
                  <CardDescription>
                    {item.events.map(eventLabel).join(' → ')} · v{item.first_seq}
                    {item.last_seq !== item.first_seq ? `–v${item.last_seq}` : ''}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <CompareView
                    kind={entity.kind}
                    before={b}
                    after={a}
                    names={names?.ok ? names.data : {}}
                    beforeLabel={versionLabel('Before', before, 'Did not exist')}
                    afterLabel={versionLabel('After', after, 'Deleted')}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </PageContainer>
  );
}

function versionLabel(side: string, version: Version | null, missing: string): string {
  if (!version) return `${side} · ${missing}`;
  return `${side} · v${version.seq} ${eventLabel(version.event).toLowerCase()}`;
}
