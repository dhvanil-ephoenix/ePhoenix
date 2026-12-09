import { caseStudyPath } from '@/lib/catalog/paths';
import type { CaseStudy } from '@/lib/catalog/types';
import type { MediaImage } from '@/lib/media';
import { uiText } from '@/lib/ui-text';

/** Words that differ between how a client, a testimonial and a case study name the company. */
const NOISE = new Set([
  'the',
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'inc',
  'co',
  'association'
]);

/**
 * A company name reduced for matching: lower case, letters and digits only, without the legal
 * and filler words ("P.B. Tractors Pvt. Ltd." and "P&B Tractors" both give "pbtractors").
 */
export function clientKey(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/&/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !NOISE.has(word))
    .join('');
}

/**
 * The button label for a client's own link: some clients are apps, linked to their store page,
 * so the label names the store; any other link is their website.
 */
export function clientLinkLabel(url: string): string {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return uiText.halyard.visitWebsite;
  }
  if (host === 'play.google.com') return uiText.halyard.viewOnGooglePlay;
  if (host === 'apps.apple.com' || host === 'itunes.apple.com')
    return uiText.halyard.viewOnAppStore;
  return uiText.halyard.visitWebsite;
}

export interface ClientPeek {
  id: string;
  name: string;
  logo: MediaImage | null;
  quote: string | null;
  /** Who said the quote: "Name, Role". */
  quoteBy: string | null;
  action: { label: string; href: string } | null;
}

interface ClientRow {
  id: string;
  name: string;
  url: string | null;
  logo_media_id: string;
}
interface TestimonialRow {
  quote: string;
  author: string;
  role: string | null;
  company: string | null;
}

/**
 * The hover card of each client logo: its name and logo, a line from its testimonial when there
 * is one, and a button to its case study when there is one, else to its own link (website or app store).
 */
export function clientPeeks(
  clients: readonly ClientRow[],
  testimonials: readonly TestimonialRow[],
  caseStudies: readonly Pick<CaseStudy, 'slug' | 'client_name'>[],
  logos: Readonly<Record<string, MediaImage>>
): ClientPeek[] {
  const byCompany = new Map(
    testimonials.filter((t) => clientKey(t.company)).map((t) => [clientKey(t.company), t] as const)
  );
  const caseByClient = new Map(
    caseStudies
      .filter((c) => clientKey(c.client_name))
      .map((c) => [clientKey(c.client_name), c] as const)
  );
  return clients.map((client) => {
    const key = clientKey(client.name);
    const testimonial = byCompany.get(key);
    const caseStudy = caseByClient.get(key);
    const action = caseStudy
      ? { label: uiText.halyard.readCaseStudy, href: caseStudyPath(caseStudy.slug) }
      : client.url
        ? { label: clientLinkLabel(client.url), href: client.url }
        : null;
    return {
      id: client.id,
      name: client.name,
      logo: logos[client.logo_media_id] ?? null,
      quote: testimonial?.quote ?? null,
      quoteBy: testimonial
        ? [testimonial.author, testimonial.role].filter(Boolean).join(', ')
        : null,
      action
    };
  });
}
