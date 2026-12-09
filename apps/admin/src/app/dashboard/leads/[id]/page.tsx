import { notFound } from 'next/navigation';
import { z } from 'zod';
import PageContainer from '@/components/layout/page-container';
import { LeadDetails } from '@/features/leads/components/lead-details';
import { LeadForm } from '@/features/leads/components/lead-form';
import type { LeadStatus } from '@/features/leads/filters';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Lead' };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();
  const { data: lead, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!lead) notFound();
  return (
    <PageContainer
      pageTitle={lead.full_name}
      breadcrumb={lead.full_name}
      pageDescription='A form submission from the site.'
    >
      <div className='grid gap-8 lg:grid-cols-2'>
        <section aria-labelledby='lead-details' className='grid gap-4'>
          <h2 id='lead-details' className='text-base font-medium'>
            Details
          </h2>
          <LeadDetails lead={lead} />
        </section>
        <section aria-labelledby='lead-follow-up' className='grid content-start gap-4'>
          <h2 id='lead-follow-up' className='text-base font-medium'>
            Follow-up
          </h2>
          <LeadForm id={lead.id} status={lead.status as LeadStatus} notes={lead.notes ?? ''} />
        </section>
      </div>
    </PageContainer>
  );
}
