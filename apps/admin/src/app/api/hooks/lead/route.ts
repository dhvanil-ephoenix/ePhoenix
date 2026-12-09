import { NextResponse } from 'next/server';
import { z } from 'zod';
import { leadEmail, leadRecipient, oneLine, secretMatches } from '@/features/leads/email';
import { mailConfigured, sendMail } from '@/lib/mail';
import { createServiceClient } from '@/lib/supabase/service';

const bodySchema = z.object({ leadId: z.uuid() });

/**
 * Called by the database (pg_net) after each new lead: verifies the shared
 * secret, loads the lead with the service role and emails the recipient set
 * in site settings.
 */
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get('x-lead-secret'), process.env.LEAD_NOTIFY_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  if (!mailConfigured()) return NextResponse.json({ skipped: 'mail is not configured' });

  const supabase = createServiceClient();
  const [{ data: lead }, { data: settings }] = await Promise.all([
    supabase
      .from('leads')
      .select('id, full_name, email, phone, company, details, source_path, created_at')
      .eq('id', parsed.data.leadId)
      .maybeSingle(),
    supabase.from('site_settings').select('name, lead_recipient, contact').eq('id', 1).maybeSingle()
  ]);
  if (!lead) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const to = settings ? leadRecipient(settings) : null;
  if (!to) return NextResponse.json({ skipped: 'no recipient' });

  const adminUrl = process.env.ADMIN_URL ?? new URL(request.url).origin;
  const mail = leadEmail(lead, settings?.name ?? 'the website', adminUrl);
  try {
    await sendMail({ to, replyTo: oneLine(lead.email, 254), ...mail });
  } catch (error) {
    console.error('Lead email failed', error);
    return NextResponse.json({ error: 'mail failed' }, { status: 502 });
  }
  return NextResponse.json({ sent: true });
}
