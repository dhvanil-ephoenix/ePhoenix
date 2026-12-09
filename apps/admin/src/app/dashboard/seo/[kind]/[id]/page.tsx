import { mediaUrl } from '@ephoenix/db/queries';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { BreadcrumbTitle } from '@/components/app/breadcrumb-title';
import PageContainer from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { SerpPreview } from '@/features/pages/components/serp-preview';
import { ChecklistView, ScoreBadge } from '@/features/seo/components/checklist-view';
import { SocialPreview } from '@/features/seo/components/social-preview';
import { isSeoKind, loadSeoEntries, SEO_KINDS } from '@/features/seo/load';
import { editHref } from '@/features/publishing/entities';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'SEO check' };

export default async function SeoEntryPage({
  params
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id } = await params;
  if (!isSeoKind(kind) || !z.uuid().safeParse(id).success) notFound();
  const { entries, siteName } = await loadSeoEntries(kind, { id, pageSize: 1 });
  const entry = entries[0];
  if (!entry) notFound();
  const { supabase } = await requireAdmin();
  const { data: image } = entry.ogImageId
    ? await supabase
        .from('media')
        .select('path, alt, width, height')
        .eq('id', entry.ogImageId)
        .maybeSingle()
    : { data: null };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const url = siteUrl ? new URL(entry.path, siteUrl).toString() : entry.path;

  return (
    <PageContainer
      pageTitle={entry.title || entry.path}
      breadcrumb={entry.title || entry.path}
      pageDescription={`SEO check for ${entry.path}`}
      pageHeaderAction={
        <Button
          nativeButton={false}
          variant='outline'
          render={<Link href={editHref(kind, entry.id)} aria-label='Edit this page' />}
        >
          Edit
        </Button>
      }
    >
      <BreadcrumbTitle path={`/dashboard/seo/${kind}`} title={SEO_KINDS[kind].label} />
      <div className='grid gap-6 lg:grid-cols-2'>
        <section aria-labelledby='checklist-title' className='grid content-start gap-3'>
          <h2 id='checklist-title' className='flex items-center gap-2 text-base font-medium'>
            Checklist <ScoreBadge score={entry.score} />
          </h2>
          <ChecklistView items={entry.items} />
        </section>
        <div className='grid content-start gap-4'>
          {siteUrl && (
            <SerpPreview
              pageTitle={entry.searchTitle}
              seoTitle={entry.searchTitle}
              description={entry.description}
              path={entry.path}
              siteUrl={siteUrl}
              siteName={siteName}
              template='%s'
              noindex={entry.noindex}
            />
          )}
          <SocialPreview
            title={entry.searchTitle}
            description={entry.description}
            url={url}
            image={
              image
                ? {
                    url: mediaUrl(image.path),
                    alt: image.alt,
                    width: image.width,
                    height: image.height
                  }
                : null
            }
          />
        </div>
      </div>
    </PageContainer>
  );
}
