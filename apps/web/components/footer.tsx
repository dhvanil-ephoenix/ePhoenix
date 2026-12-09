import type { Footer as FooterData } from '@ephoenix/content';
import type { CSSProperties, ReactNode } from 'react';
import { copyrightLine } from '@/lib/copyright';
import { mailtoLink, telLink } from '@/lib/links';
import type { MediaImage } from '@/lib/media';
import { platformLabel, type SiteContact, type SiteSocial } from '@/lib/site-data';
import { uiText } from '@/lib/ui-text';
import { TileFooter } from './halyard/tile-footer';
import { brandWord } from './halyard/brand';
import { SmartLink } from './smart-link';

export interface FooterProps {
  siteName: string;
  footer: FooterData | null;
  contact: SiteContact;
  socials: SiteSocial[];
  /** Year for {year} in the copyright line. */
  year: number;
  /** The site logo: its coloured mark (the X) stands in for that letter of the big word. */
  logo?: MediaImage | null;
}

/** The social icons the footer knows, drawn on a 24×24 grid; others show their initial. */
const ICONS: Record<string, ReactNode> = {
  x: (
    <path
      d='M17.6 3.5h2.9l-6.3 7.2 7.4 9.8h-5.8l-4.5-5.9-5.2 5.9H3.2l6.7-7.7L2.8 3.5h5.9l4.1 5.4 4.8-5.4Zm-1 15.3h1.6L7.9 5.1H6.2l10.4 13.7Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.1'
      strokeLinejoin='round'
    />
  ),
  linkedin: (
    <g
      fill='none'
      stroke='currentColor'
      strokeWidth='1.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    >
      <rect x='3.5' y='3.5' width='17' height='17' rx='2.5' />
      <path d='M8 10.5V16M12 16v-5.5M12 13c0-1.6 1-2.6 2.4-2.6s2.1.9 2.1 2.4V16' />
      <circle cx='8' cy='7.7' r='.55' fill='currentColor' />
    </g>
  ),
  youtube: (
    <g fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinejoin='round'>
      <rect x='2.75' y='5.5' width='18.5' height='13' rx='4' />
      <path d='M10.2 9.3v5.4l4.6-2.7-4.6-2.7Z' />
    </g>
  ),
  instagram: (
    <g fill='none' stroke='currentColor' strokeWidth='1.5'>
      <rect x='3.5' y='3.5' width='17' height='17' rx='5' />
      <circle cx='12' cy='12' r='3.9' />
      <circle cx='17.1' cy='6.9' r='.6' fill='currentColor' stroke='none' />
    </g>
  ),
  facebook: (
    <path
      d='M14 8.5h2.5V5H14c-2.2 0-3.5 1.4-3.5 3.6V11H8v3.5h2.5V21H14v-6.5h2.4l.6-3.5h-3V9c0-.3.2-.5.5-.5Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.4'
      strokeLinejoin='round'
    />
  ),
  github: (
    <path
      d='M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  ),
  dribbble: (
    <g fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round'>
      <circle cx='12' cy='12' r='8.5' />
      <path d='M8.6 4.2c3.4 4.4 5.4 9.6 6.1 15.6M3.6 10.6c5.6.3 10.4-1 13.9-4.4M5.6 17.6c3.4-4.2 8.6-5.6 14.8-3.6' />
    </g>
  )
};
ICONS['twitter'] = ICONS['x'];

function SocialIcon({ platform }: { platform: string }) {
  const icon = ICONS[platform];
  return (
    <svg viewBox='0 0 24 24' aria-hidden='true'>
      {icon ?? (
        <text x='12' y='16.5' textAnchor='middle' fontSize='12' fill='currentColor'>
          {platformLabel(platform).charAt(0)}
        </text>
      )}
    </svg>
  );
}

/** Where a piece of the footer comes in when it is first seen: its column, then its row. */
const at = (column: number, row: number) =>
  ({ '--footer-col': column, '--footer-row': row }) as CSSProperties;

/** A column of links under a small uppercase label. */
function LinkColumn({
  title,
  links,
  column
}: {
  title: string;
  links: readonly { label: string; href: string }[];
  column: number;
}) {
  return (
    <nav className='footer__col' aria-label={title}>
      <p className='footer__label footer__fade' style={at(column, 0)}>
        {title}
      </p>
      <ul className='footer__links'>
        {links.map((link, row) => (
          <li
            key={`${link.href}-${link.label}`}
            className='footer__fade'
            style={at(column, row + 1)}
          >
            <SmartLink href={link.href} className='footer__link'>
              {link.label}
            </SmartLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The site footer (components/halyard/tile-footer.tsx) drawn in the theme: a navy sheet with cut
 * corners. Along the top, the site's name, the tagline, the ways to reach us and the social
 * profiles, then one column per footer-global column and one for the legal links; under a
 * hairline, the copyright and a link back to the top; and along the bottom the brand, enormous,
 * built from small diamonds and cropped by the edge (its last letter drawn as the logo's coloured
 * mark, when the logo has one). Everything comes from the footer global and site settings.
 */
export function Footer({ siteName, footer, contact, socials, year, logo = null }: FooterProps) {
  const brand = brandWord(siteName);
  const columns = footer?.columns ?? [];
  const legal = footer?.legal ?? [];
  const social = (footer?.showSocials ?? true) ? socials : [];
  const showContact = footer?.showContact ?? true;
  const email = showContact ? contact.emails.sales : null;
  const phone = showContact ? (contact.phones[0] ?? null) : null;
  const emailLink = mailtoLink(email);
  const phoneLink = telLink(phone);
  const copyright = copyrightLine(footer?.copyright, siteName, year);
  const columnCount = columns.length + (legal.length ? 1 : 0);

  return (
    <TileFooter word={brand} logo={logo}>
      <div className='footer__top' style={{ '--footer-cols': columnCount } as CSSProperties}>
        <div className='footer__brand'>
          <p className='footer__name footer__fade' style={at(0, 0)}>
            {siteName}
          </p>
          {footer?.tagline ? (
            <p className='footer__tagline footer__fade' style={at(0, 1)}>
              {footer.tagline}
            </p>
          ) : null}
          {(email && emailLink) || (phone && phoneLink) ? (
            <div className='footer__reach'>
              {email && emailLink ? (
                <p className='footer__fade' style={at(0, 2)}>
                  {uiText.footer.write}{' '}
                  <SmartLink href={null} link={emailLink}>
                    {email}
                  </SmartLink>
                </p>
              ) : null}
              {phone && phoneLink ? (
                <p className='footer__fade' style={at(0, 3)}>
                  {uiText.footer.call}{' '}
                  <SmartLink href={null} link={phoneLink}>
                    {phone}
                  </SmartLink>
                </p>
              ) : null}
            </div>
          ) : null}
          {social.length ? (
            <ul className='footer__socials'>
              {social.map((profile, index) => (
                <li key={profile.url} className='footer__fade' style={at(0, 4 + index)}>
                  <SmartLink href={profile.url} className='footer__soc'>
                    <SocialIcon platform={profile.platform} />
                    <span className='u-sr'>{platformLabel(profile.platform)}</span>
                    <span className='footer__tip' aria-hidden='true'>
                      {platformLabel(profile.platform)}
                    </span>
                  </SmartLink>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {columns.map((column, index) => (
          <LinkColumn
            key={column.title}
            title={column.title}
            links={column.links}
            column={index + 1}
          />
        ))}
        {legal.length ? (
          <LinkColumn title={uiText.legalNav} links={legal} column={columns.length + 1} />
        ) : null}
      </div>
      <div className='footer__rule'>
        <p className='footer__meta'>{copyright}</p>
        <a className='footer__up' href='#top'>
          {uiText.backToTop}
          <svg viewBox='0 0 12 12' aria-hidden='true'>
            <path
              d='M6 10V2M2.5 5.5 6 2l3.5 3.5'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.4'
              strokeLinecap='round'
              strokeLinejoin='round'
            />
          </svg>
        </a>
      </div>
    </TileFooter>
  );
}
