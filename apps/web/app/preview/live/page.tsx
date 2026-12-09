import type { Metadata } from 'next';
import { LivePreview } from '@/components/live-preview';
import { originOf } from '@/lib/security-headers';
/*
  Imported only for what it brings in: the sections arrive later, drawn by ./actions, and a
  production build gives this page only the browser parts its own imports reach (split headings,
  forms, carousels, …). Without this, any section that uses one fails to draw ("Could not find the
  module … in the React Client Manifest") and the frame shows the error page.
*/
// oxlint-disable-next-line import/no-unassigned-import
import './view';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * /preview/live: the admin's live preview frame. The page itself is an empty shell in the site's
 * layout (header and footer as they are live); what goes in it arrives from the admin and is
 * rendered on demand (see ./actions). Only the admin may frame it (CSP frame-ancestors).
 */
export default function LivePreviewPage() {
  return <LivePreview adminOrigin={originOf(process.env.NEXT_PUBLIC_ADMIN_URL)} />;
}
