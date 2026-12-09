'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';

/** Shown while an edited slug differs from the published one. */
export function SlugNotice({
  current,
  live,
  prefix
}: {
  current: unknown;
  live: string | null;
  prefix: string | null;
}) {
  if (!live || typeof current !== 'string' || !current || current === live) return null;
  const from = prefix ? `${prefix}${live}` : live;
  const to = prefix ? `${prefix}${current}` : current;
  return (
    <Alert>
      <AlertDescription>
        The address changes from <code>{from}</code> to <code>{to}</code> when you publish. The old
        address keeps working: it redirects to the new one automatically.
      </AlertDescription>
    </Alert>
  );
}
