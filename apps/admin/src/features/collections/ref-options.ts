'use server';

import type { RefCollection } from '@ephoenix/content/fields';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';

export interface RefOption {
  id: string;
  label: string;
  published: boolean;
}

const refSchema = z.enum([
  'clients',
  'stats',
  'testimonials',
  'faqs',
  'team',
  'case_studies',
  'services',
  'industries',
  'tags',
  'authors',
  'service_categories',
  'section_templates'
]);

const order = <T extends { order: (c: string) => T }>(q: T) => q.order('sort').order('id');

/** Live rows of a collection for a block's reference picker (ordered by sort). */
export async function listRefOptions(
  collection: RefCollection
): Promise<ActionResult<RefOption[]>> {
  return runAction(async () => {
    const parsed = refSchema.safeParse(collection);
    if (!parsed.success) throw new ActionError('Unknown collection.');
    const { supabase } = await requireAdmin();
    switch (parsed.data) {
      case 'clients': {
        const { data, error } = await order(
          supabase.from('clients').select('id, name, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: r.published }));
      }
      case 'stats': {
        const { data, error } = await order(
          supabase.from('stats').select('id, value, label, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({
          id: r.id,
          label: `${r.value} ${r.label}`,
          published: r.published
        }));
      }
      case 'testimonials': {
        const { data, error } = await order(
          supabase.from('testimonials').select('id, author, company, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({
          id: r.id,
          label: r.company ? `${r.author}, ${r.company}` : r.author,
          published: r.published
        }));
      }
      case 'faqs': {
        const { data, error } = await order(
          supabase.from('faqs').select('id, question, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.question, published: r.published }));
      }
      case 'case_studies': {
        const { data, error } = await supabase
          .from('case_studies')
          .select('id, title, published')
          .order('published_at', { ascending: false })
          .order('id')
          .limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.title, published: r.published }));
      }
      case 'services': {
        const { data, error } = await order(
          supabase.from('services').select('id, title, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.title, published: r.published }));
      }
      case 'industries': {
        const { data, error } = await order(
          supabase.from('industries').select('id, name, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: r.published }));
      }
      case 'service_categories': {
        const { data, error } = await order(
          supabase.from('service_categories').select('id, name, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: r.published }));
      }
      case 'section_templates': {
        const { data, error } = await supabase
          .from('section_templates')
          .select('id, name')
          .order('name')
          .limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: true }));
      }
      case 'tags': {
        const { data, error } = await supabase
          .from('tags')
          .select('id, name, published')
          .order('name')
          .limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: r.published }));
      }
      case 'authors': {
        const { data, error } = await supabase
          .from('authors')
          .select('id, name, published')
          .order('name')
          .limit(500);
        if (error) throw error;
        return data.map((r) => ({ id: r.id, label: r.name, published: r.published }));
      }
      case 'team': {
        const { data, error } = await order(
          supabase.from('team_members').select('id, name, role, published')
        ).limit(500);
        if (error) throw error;
        return data.map((r) => ({
          id: r.id,
          label: `${r.name} (${r.role})`,
          published: r.published
        }));
      }
    }
  });
}
