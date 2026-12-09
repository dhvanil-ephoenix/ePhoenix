import { createPublicClient } from '@ephoenix/db/public';
import { getClients, getFaqs, getStats, getTeam, getTestimonials } from '@ephoenix/db/queries';
import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';
import { overlayCollection } from './collection-drafts';
import { currentDrafts } from './preview';

/**
 * Cached reads of the shared collections. Each takes the ids a block selected (order kept); an
 * empty or missing list means "all published rows" where the block allows it. Ids are validated
 * before they reach a query and the result is cached under the collection's tag.
 */

const uuid = z.uuid();
const cleanIds = (ids: readonly string[] | null | undefined) =>
  (ids ?? []).filter((id) => uuid.safeParse(id).success);

type Rows<F extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<F>>;

async function loadTestimonialsLive(
  ids?: readonly string[] | null
): Promise<Rows<typeof getTestimonials>> {
  'use cache';
  cacheTag('testimonials', 'media');
  cacheLife('max');
  const list = cleanIds(ids);
  return getTestimonials(createPublicClient(), list.length ? list : undefined);
}

async function loadFaqsLive(ids: readonly string[]): Promise<Rows<typeof getFaqs>> {
  'use cache';
  cacheTag('faqs');
  cacheLife('max');
  const list = cleanIds(ids);
  return list.length ? getFaqs(createPublicClient(), list) : [];
}

async function loadClientsLive(ids?: readonly string[] | null): Promise<Rows<typeof getClients>> {
  'use cache';
  cacheTag('clients');
  cacheLife('max');
  const list = cleanIds(ids);
  return getClients(createPublicClient(), list.length ? list : undefined);
}

async function loadStatsLive(ids: readonly string[]): Promise<Rows<typeof getStats>> {
  'use cache';
  cacheTag('stats');
  cacheLife('max');
  const list = cleanIds(ids);
  return list.length ? getStats(createPublicClient(), list) : [];
}

async function loadTeamLive(ids?: readonly string[] | null): Promise<Rows<typeof getTeam>> {
  'use cache';
  cacheTag('team');
  cacheLife('max');
  const list = cleanIds(ids);
  return getTeam(createPublicClient(), list.length ? list : undefined);
}

/** Rows for this request: published, with any preview drafts of the collection on top. */
async function withDrafts<T extends { id: string }>(
  type: Parameters<typeof overlayCollection>[0],
  rows: T[],
  ids: readonly string[] | null | undefined
): Promise<T[]> {
  const drafts = await currentDrafts();
  return drafts.length ? overlayCollection(type, rows, cleanIds(ids), drafts) : rows;
}

export async function loadTestimonials(ids?: readonly string[] | null) {
  return withDrafts('testimonial', await loadTestimonialsLive(ids), ids);
}

export async function loadFaqs(ids: readonly string[]) {
  if (!cleanIds(ids).length) return [];
  return withDrafts('faq', await loadFaqsLive(ids), ids);
}

export async function loadClients(ids?: readonly string[] | null) {
  return withDrafts('client', await loadClientsLive(ids), ids);
}

export async function loadStats(ids: readonly string[]) {
  if (!cleanIds(ids).length) return [];
  return withDrafts('stat', await loadStatsLive(ids), ids);
}

export async function loadTeam(ids?: readonly string[] | null) {
  return withDrafts('team_member', await loadTeamLive(ids), ids);
}
