import type { ReactNode } from 'react';
import type { MediaImage } from '@/lib/media';
import { SmartLink } from '../smart-link';
import { Shard } from './art';
import { PeekFit } from './peek-fit';

export interface PeekCard {
  title: string;
  text?: string | null;
  image?: MediaImage | null;
}

/**
 * A link with a preview card on hover or keyboard focus: the page's photo (a torn shard in its
 * own colours), its title and a short description, on a paper plate that rises above the link
 * (below it when there is no room above) and is nudged to stay inside the window
 * (components/halyard/peek-fit.tsx). The card repeats what the linked page says, so it is hidden
 * from assistive tech; the link itself is unchanged.
 */
export function PeekLink({
  href,
  card,
  className,
  children
}: {
  href: string;
  card: PeekCard;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className='hx-peek'>
      <SmartLink href={href} className={className}>
        {children}
      </SmartLink>
      <span className='peek__card' aria-hidden='true'>
        {card.image ? (
          <Shard image={card.image} alt='' cut='b' colour sizes='272px' className='peek__photo' />
        ) : null}
        <span className='peek__title'>{card.title}</span>
        {card.text && card.text.trim() !== card.title.trim() ? (
          <span className='peek__text'>{card.text}</span>
        ) : null}
      </span>
      <PeekFit />
    </span>
  );
}
