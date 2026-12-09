import type { BreadcrumbItem } from '@ephoenix/seo';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from './smart-link';

/**
 * Visible breadcrumbs from the shared trail (the same trail feeds BreadcrumbList), as Halyard's
 * UPPERCASE labels joined by slashes, under the fixed bar and over the page head. Hidden on the
 * home page, where the trail is Home alone.
 */
export function Breadcrumbs({
  trail,
  className
}: {
  trail: readonly BreadcrumbItem[];
  className?: string;
}) {
  if (trail.length < 2) return null;
  return (
    <nav
      aria-label={uiText.breadcrumb}
      className={['hx-crumbs', 'm-text-4', className].filter(Boolean).join(' ')}
    >
      <ol className='crumbs__list'>
        {trail.map((item) => (
          <li key={item.path} className='crumbs__item'>
            {item.current ? (
              <span aria-current='page' className='crumbs__current'>
                {item.name}
              </span>
            ) : (
              <SmartLink href={item.path} className='crumbs__link'>
                {item.name}
              </SmartLink>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
