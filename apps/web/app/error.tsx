'use client';

import { useEffect } from 'react';
import { ButtonArrow, ButtonLink } from '@/components/halyard/art';
import { HxNotice } from '@/components/halyard/notice';
import { PageReady } from '@/components/motion-kit';
import { uiText } from '@/lib/ui-text';

/** Shared error page for errors below the root layout; the header and footer stay in place. */
export default function ErrorPage({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id='main' tabIndex={-1}>
      <HxNotice
        id='error-title'
        code={uiText.errorCode}
        title={uiText.errorTitle}
        lead={uiText.errorText}
      >
        <button type='button' className='m-btn' onClick={reset}>
          <span className='m-btn__label'>{uiText.tryAgain}</span>
          <ButtonArrow className='m-btn__icon' />
        </button>
        <ButtonLink href='/' variant='outline'>
          {uiText.backHome}
        </ButtonLink>
      </HxNotice>
      <PageReady />
    </main>
  );
}
