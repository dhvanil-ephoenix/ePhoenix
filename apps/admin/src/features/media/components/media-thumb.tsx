import Image from 'next/image';
import type { MediaItem } from '../actions';
import { cn } from '@/lib/utils';

/**
 * A library item's preview: the image, or a video's first frame (muted, never playing, with a
 * Video badge). The className sizes it either way.
 */
export function MediaThumb({
  item,
  className
}: {
  item: Pick<MediaItem, 'url' | 'alt' | 'width' | 'height' | 'mime'>;
  className?: string;
}) {
  if (item.mime.startsWith('video/')) {
    return (
      <span className={cn('relative block overflow-hidden', className)}>
        {/* #t=0.1 asks the browser for the first frame rather than a blank poster. */}
        <video
          src={`${item.url}#t=0.1`}
          muted
          playsInline
          preload='metadata'
          aria-label={item.alt}
          className='size-full object-contain'
        />
        <span className='bg-background/90 text-foreground absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase'>
          Video
        </span>
      </span>
    );
  }
  return (
    <Image
      src={item.url}
      alt={item.alt}
      width={item.width}
      height={item.height}
      unoptimized
      className={className}
    />
  );
}

/** "png", "mp4": the short type of a file, for its caption. */
export const mediaType = (mime: string) => mime.split('/')[1] ?? mime;
