'use client';

import { ButtonArrow } from '@/components/halyard/art';
import { HxNotice } from '@/components/halyard/notice';
import { fontVariables } from '@/lib/fonts';
import { SITE_LANGUAGE } from '@/lib/site-config';
import { uiText } from '@/lib/ui-text';
/* oxlint-disable import/no-unassigned-import */
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/halyard/pages.css';
/* oxlint-enable import/no-unassigned-import */

/**
 * Last-resort error page for failures in the root layout itself (for example the database is
 * unreachable). It renders outside the layout, so it brings the site's fonts and the theme's
 * page styles itself, and shows the same notice as the other error pages. It cannot read
 * settings, so it uses only interface text and the fallback tokens.
 */
export default function GlobalError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang={SITE_LANGUAGE} className={fontVariables}>
      <body>
        <main id='main'>
          <HxNotice
            id='global-error-title'
            code={uiText.errorCode}
            title={uiText.errorTitle}
            lead={uiText.errorText}
          >
            <button type='button' className='m-btn' onClick={reset}>
              <span className='m-btn__label'>{uiText.tryAgain}</span>
              <ButtonArrow className='m-btn__icon' />
            </button>
            {/* A plain link: the app around it may be broken, so this reloads the home page. */}
            <a className='m-btn-2' href='/'>
              <span className='m-btn-2__label'>{uiText.backHome}</span>
              <ButtonArrow className='m-btn-2__icon' />
            </a>
          </HxNotice>
        </main>
      </body>
    </html>
  );
}
