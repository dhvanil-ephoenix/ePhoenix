import { toast } from 'sonner';
import type { Issue } from './issues';

/** "2 fields need fixing before this can be saved." (fields, not problems: one field may have two). */
export function issuesTitle(found: readonly Issue[]): string {
  const fields = new Set(found.map((issue) => issue.path)).size;
  if (fields === 0) return 'Some fields need fixing before this can be saved.';
  return fields === 1
    ? '1 field needs fixing before this can be saved.'
    : `${fields} fields need fixing before this can be saved.`;
}

/** The first problem in one line, for places that take text only (the preview tab). */
export const issueLine = (issue: Issue) => `${issue.label}: ${issue.message}`;

/**
 * Tells the editor a save failed and where: how many fields, the first one (where it is, and what
 * is wrong), and Show to be taken to it again. A later failure replaces it.
 */
export function toastIssues(found: readonly Issue[], onShow: (issue: Issue) => void) {
  const first = found[0];
  toast.error(issuesTitle(found), {
    id: 'form-issues',
    duration: 8000,
    description: first ? (
      <span className='grid gap-0.5'>
        <span className='font-medium'>{first.label}</span>
        <span>{first.message}</span>
      </span>
    ) : undefined,
    action: first ? { label: 'Show', onClick: () => onShow(first) } : undefined
  });
}
