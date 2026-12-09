import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from 'react';

/** Minimal stand-ins for next/link and next/image in unit tests (no router or optimizer). */
export function MockLink({
  href,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode }) {
  return (
    <a href={String(href)} {...rest}>
      {children}
    </a>
  );
}

export function MockImage({
  priority: _priority,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) {
  // A plain <img> is the point here: unit tests have no image optimizer.
  // oxlint-disable-next-line nextjs/no-img-element
  return <img {...props} alt={props.alt ?? ''} />;
}
