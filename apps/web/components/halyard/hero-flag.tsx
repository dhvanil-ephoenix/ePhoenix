'use client';

import { useEffect } from 'react';

/**
 * Marks <html data-hero-photo> while the home hero's photo is on the page, so the fixed header
 * reads light over it (styles/halyard/derived.css). Next keeps a page it navigates away from in
 * the document, hidden; its effects are cleaned up, so the mark follows the page actually shown.
 */
export function HeroFlag() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-hero-photo', '');
    return () => root.removeAttribute('data-hero-photo');
  }, []);
  return null;
}
