import type { DraftInfo } from '@/features/publishing/core';
import { formatDateTime } from './format';

/**
 * Where an entry stands, in one set of words for the lists, the publishing queue and the editor.
 *
 * - published: "Live", on the site as it is
 * - draft: "Draft · not live", saved but never published
 * - modified: "Unpublished changes", on the site with saved changes that are not live yet
 * - scheduled: a draft that publishes itself at a set time
 * - deleting: publishing removes it from the site
 * - hidden: published, but switched off (a collection item's "Show on the site")
 * - unpublished: "Not live", not on the site and no draft
 */
export type StatusKey =
  | 'published'
  | 'draft'
  | 'modified'
  | 'scheduled'
  | 'deleting'
  | 'hidden'
  | 'unpublished';

export interface EntryStatusInfo {
  key: StatusKey;
  label: string;
  /** One line on what the status means (the editor's side panel, a badge's tooltip). */
  detail: string;
}

export interface StatusInput {
  /** Whether a published row exists. */
  isLive: boolean;
  /** A live row that is switched off on the site. */
  hidden?: boolean;
  draft: Pick<DraftInfo, 'status' | 'action' | 'publishAt'> | null;
}

export function statusOf({ isLive, hidden = false, draft }: StatusInput): EntryStatusInfo {
  if (draft?.status === 'scheduled' && draft.publishAt) {
    return {
      key: 'scheduled',
      label: 'Scheduled',
      detail: `Publishes on ${formatDateTime(draft.publishAt)}.`
    };
  }
  if (draft?.action === 'delete') {
    return { key: 'deleting', label: 'Deleting', detail: 'Publishing removes it from the site.' };
  }
  if (draft && isLive) {
    return {
      key: 'modified',
      label: 'Unpublished changes',
      detail: 'The site shows the published version until you publish these changes.'
    };
  }
  if (draft) {
    return { key: 'draft', label: 'Draft · not live', detail: 'Saved, but not on the site yet.' };
  }
  if (isLive && hidden) {
    return { key: 'hidden', label: 'Hidden', detail: 'Published, but switched off on the site.' };
  }
  if (isLive) return { key: 'published', label: 'Live', detail: 'On the site as it is.' };
  return { key: 'unpublished', label: 'Not live', detail: 'Not on the site.' };
}
