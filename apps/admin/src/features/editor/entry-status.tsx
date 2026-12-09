import { StatusBadge } from '@/components/app/status-badge';
import type { DraftInfo } from '@/lib/publishing';
import { statusOf } from '@/lib/status';

/** Where the open entry stands, in the editor's header and side panel. */
export function EntryStatus({ isLive, draft }: { isLive: boolean; draft: DraftInfo | null }) {
  return <StatusBadge status={statusOf({ isLive, draft })} data-testid='entry-status' />;
}
