import Link from 'next/link';
import type { ReactNode } from 'react';
import { safeLink, type SafeLink } from '@/lib/links';

interface SmartLinkProps {
  href: string | null | undefined;
  /** Pre-classified link (mailto:, tel:); takes precedence over href. */
  link?: SafeLink | null;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  'aria-current'?: 'page';
  /** For menus that preview the entry under the pointer or focus. */
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  'data-active'?: string;
}

/**
 * A link from content. Same-site paths use next/link; https:// links open in the same tab with
 * rel="noopener noreferrer"; mailto:/tel: come pre-validated. Anything unsafe renders as text.
 */
export function SmartLink({ href, link, className, children, onClick, ...rest }: SmartLinkProps) {
  const target = link ?? safeLink(href);
  if (!target) return <span className={className}>{children}</span>;
  if (target.kind === 'internal') {
    return (
      <Link href={target.href} className={className} onClick={onClick} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={target.href}
      className={className}
      onClick={onClick}
      rel={target.kind === 'external' ? 'noopener noreferrer' : undefined}
      {...rest}
    >
      {children}
    </a>
  );
}
