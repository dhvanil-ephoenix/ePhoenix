import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import type { SafeLink } from '@/lib/links';
import type { MediaImage } from '@/lib/media';
import { SmartLink } from '../smart-link';

/*
  Halyard's art and button atoms (8B, MIT) as components. The look lives in styles/base.css
  (.m-arrow, .m-shard, .m-bit, .m-badge, .m-btn…); these only render the markup it expects.
*/

const pieces = (count: number) => Array.from({ length: count }, (_, index) => <i key={index} />);

/**
 * The paper-cut arrow. `flow`: the full arrow, torn pieces flowing along the shaft (the hero,
 * the dial, the report cover, the contact line). Without it: the plain glyph (list items, the
 * shifts ledger, the voices thread). Size and rotation come from the className.
 */
export function Arrow({ className, flow = false }: { className?: string; flow?: boolean }) {
  const classes = ['m-arrow', className].filter(Boolean).join(' ');
  if (!flow) {
    return (
      <span className={classes} aria-hidden='true'>
        <span className='m-arrow__part m-arrow__shaft' />
        <span className='m-arrow__part m-arrow__upper' />
        <span className='m-arrow__part m-arrow__lower' />
      </span>
    );
  }
  return (
    <div className={classes} aria-hidden='true'>
      <span className='m-arrow__part m-arrow__shaft'>
        <span className='m-arrow__flow'>
          <span className='m-arrow__band'>{pieces(6)}</span>
          <span className='m-arrow__band'>{pieces(6)}</span>
          <span className='m-arrow__band'>{pieces(6)}</span>
        </span>
      </span>
      <span className='m-arrow__part m-arrow__upper'>{pieces(3)}</span>
      <span className='m-arrow__part m-arrow__lower'>{pieces(3)}</span>
    </div>
  );
}

export type ShardCut = 'a' | 'b' | 'c' | 'd';

/** The four torn cuts, in Halyard's order, for photos placed one after another. */
export const shardCut = (index: number): ShardCut =>
  (['a', 'b', 'c', 'd'] as const)[index % 4] ?? 'a';

/**
 * A torn photo: greyscale with a grain, clipped to one of four cuts, with Halyard's red duotone
 * (`tint`) on top when asked.
 */
export function Shard({
  image,
  alt,
  cut = 'a',
  tint = false,
  colour = false,
  sizes,
  className,
  priority = false
}: {
  image: MediaImage;
  /** Overrides the media alt text ('' for a decorative photo). */
  alt?: string;
  /** One of the four torn cuts, or none (a straight-edged photo). */
  cut?: ShardCut | 'none';
  tint?: boolean;
  /** Keep the photo's own colours (no greyscale). */
  colour?: boolean;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div
      className={['m-shard', className].filter(Boolean).join(' ')}
      data-cut={cut}
      data-colour={colour ? '' : undefined}
    >
      <Image
        className='m-shard__img'
        src={image.src}
        alt={alt ?? image.alt}
        width={image.width}
        height={image.height}
        sizes={sizes}
        preload={priority}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
      />
      {tint ? <span className='m-shard__tint' aria-hidden='true' /> : null}
    </div>
  );
}

/** A loose paper piece: red (default), pink or ink. Placement comes from the className. */
export function Bit({
  paper,
  className,
  style,
  drift = false
}: {
  paper?: 'pink' | 'ink';
  className?: string;
  style?: CSSProperties;
  /** Drift with the scroll (Halyard's drift motion; its range comes from `style`). */
  drift?: boolean;
}) {
  return (
    <i
      className={['m-bit', className].filter(Boolean).join(' ')}
      data-paper={paper}
      data-8b-motion={drift ? 'drift' : undefined}
      aria-hidden='true'
      style={style}
    />
  );
}

/** The small red uppercase pill ("Next live", "Free"). */
export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={['m-badge', className].filter(Boolean).join(' ')}>{children}</span>;
}

/** The arrow icon inside Halyard's buttons. */
export function ButtonArrow({ className }: { className: string }) {
  return (
    <svg className={className} viewBox='0 0 16 16' aria-hidden='true'>
      <path d='M1 8h12M9 3.5 13.5 8 9 12.5' />
    </svg>
  );
}

const BUTTON_CLASS = { solid: 'm-btn', outline: 'm-btn-2', live: 'm-btn-3' } as const;

/**
 * Halyard's pill buttons as links: `solid` (ink, vermilion sweep), `outline` (ink outline) and
 * `live` (the small red uppercase pill). Solid and outline carry the arrow icon.
 */
export function ButtonLink({
  href,
  link,
  variant = 'solid',
  children,
  className,
  arrow = variant !== 'live',
  onClick
}: {
  href: string | null | undefined;
  link?: SafeLink | null;
  variant?: keyof typeof BUTTON_CLASS;
  children: ReactNode;
  className?: string;
  arrow?: boolean;
  onClick?: () => void;
}) {
  const base = BUTTON_CLASS[variant];
  return (
    <SmartLink
      href={href}
      link={link}
      className={[base, className].filter(Boolean).join(' ')}
      onClick={onClick}
    >
      <span className={`${base}__label`}>{children}</span>
      {arrow ? <ButtonArrow className={`${base}__icon`} /> : null}
    </SmartLink>
  );
}
