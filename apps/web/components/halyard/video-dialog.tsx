'use client';

import { useEffect, useRef, useState } from 'react';
import { uiText } from '@/lib/ui-text';
import { PlayIcon } from './carousel';

/** The player's address with autoplay on: the visitor just asked for it. */
export function autoplaySource(src: string): string {
  try {
    const url = new URL(src);
    url.searchParams.set('autoplay', '1');
    return url.toString();
  } catch {
    return src;
  }
}

/**
 * A "Watch the video" button and the popup it opens: a native modal <dialog> holding the
 * YouTube or Vimeo player. The player (a sandboxed iframe) is created only while the popup is
 * open, so nothing loads from the video host until the visitor asks, and closing it stops the
 * video. Escape, the close button or a click outside the player close it; focus goes back to the
 * button. `src` is a player address from embedSource().
 */
export function VideoDialog({
  src,
  title,
  className
}: {
  src: string;
  /** What the video is about: names the popup and the player. */
  title: string;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const name = uiText.caseShowcase.video(title);

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal?.();
  }, [open]);

  // A click on the dimmed backdrop (the dialog itself, outside the player) closes it; Escape and
  // the close button do the same from the keyboard.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const outside = (event: MouseEvent) => {
      if (event.target === el) el.close();
    };
    el.addEventListener('click', outside);
    return () => el.removeEventListener('click', outside);
  }, []);

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        ref={opener}
        type='button'
        className={className}
        aria-haspopup='dialog'
        onClick={() => setOpen(true)}
      >
        <PlayIcon />
        {uiText.caseShowcase.watch}
      </button>
      <dialog
        ref={dialog}
        className='video-dialog'
        aria-label={name}
        onClose={() => {
          setOpen(false);
          opener.current?.focus();
        }}
      >
        {open ? (
          <div className='video-dialog__frame'>
            <iframe
              src={autoplaySource(src)}
              title={name}
              referrerPolicy='strict-origin-when-cross-origin'
              sandbox='allow-scripts allow-same-origin allow-popups allow-presentation'
              allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
              allowFullScreen
            />
          </div>
        ) : null}
        <button
          type='button'
          className='video-dialog__close'
          aria-label={uiText.caseShowcase.close}
          onClick={close}
        >
          <svg viewBox='0 0 16 16' aria-hidden='true'>
            <path d='M3.5 3.5l9 9M12.5 3.5l-9 9' />
          </svg>
        </button>
      </dialog>
    </>
  );
}
