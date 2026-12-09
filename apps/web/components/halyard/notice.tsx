import type { ReactNode } from 'react';
import { SmartLink } from '../smart-link';
import { Arrow } from './art';

/**
 * A short page in the theme (not found, errors), on a sheet: on the left a giant serif code
 * ("404") in the soft wordmark blue over the flowing paper arrow; on the right the h1 (64px at
 * most), the lead, the actions (pills) and, when given, a few pages to go to instead.
 */
export function HxNotice({
  id,
  code,
  title,
  lead,
  links,
  linksLabel,
  children
}: {
  id: string;
  /** The big code on the left ("404"); decorative, the title says it in words. */
  code: string;
  title: string;
  lead: string;
  links?: readonly { label: string; href: string }[];
  linksLabel?: string;
  /** The actions (pill buttons). */
  children: ReactNode;
}) {
  return (
    <div className='hx-sheet notfound__sheet' data-tone='a'>
      <section className='hx-notfound' data-8b-section='notice' aria-labelledby={id}>
        <div className='notfound__art' aria-hidden='true'>
          <span className='notfound__code'>{code}</span>
          <Arrow flow className='notfound__arrow' />
        </div>
        <div className='notfound__body'>
          <h1 id={id} className='hx-notfound__title'>
            {title}
          </h1>
          <p className='m-text-6 notfound__lead'>{lead}</p>
          <div className='notfound__actions'>{children}</div>
          {links?.length ? (
            <nav className='notfound__links' aria-label={linksLabel}>
              {linksLabel ? <p className='m-text-4 notfound__links-label'>{linksLabel}</p> : null}
              <ul>
                {links.map((link) => (
                  <li key={link.href}>
                    <SmartLink href={link.href} className='notfound__link'>
                      {link.label}
                    </SmartLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      </section>
    </div>
  );
}
