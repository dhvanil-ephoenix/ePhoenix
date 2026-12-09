import { NextResponse, type NextRequest } from 'next/server';
import { leadSearchFilter, parseLeadFilters, toCsv } from '@/features/leads/filters';
import { requireAdmin } from '@/lib/auth';

const MAX_ROWS = 10000;

/** CSV of the filtered leads (admins only; built on the server). */
export async function GET(request: NextRequest) {
  const filters = parseLeadFilters(Object.fromEntries(request.nextUrl.searchParams));
  const { supabase } = await requireAdmin();
  let query = supabase
    .from('leads')
    .select(
      'created_at, status, full_name, email, phone, company, details, source_path, agree_marketing, notes'
    )
    .order('created_at', { ascending: false })
    .limit(MAX_ROWS);
  if (filters.status) query = query.eq('status', filters.status);
  const search = leadSearchFilter(filters.q);
  if (search) query = query.or(search);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Could not export leads.' }, { status: 500 });

  const csv = toCsv(
    [
      'Received',
      'Status',
      'Name',
      'Email',
      'Phone',
      'Company',
      'Details',
      'Sent from',
      'Marketing',
      'Notes'
    ],
    data.map((l) => [
      l.created_at,
      l.status,
      l.full_name,
      l.email,
      l.phone,
      l.company,
      l.details,
      l.source_path,
      l.agree_marketing ? 'yes' : 'no',
      l.notes
    ])
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(`﻿${csv}`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="leads-${stamp}.csv"`,
      'cache-control': 'no-store'
    }
  });
}
