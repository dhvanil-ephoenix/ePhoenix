'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { rememberRecent } from '@/lib/recent';

type Titles = Readonly<Record<string, string>>;

const TitlesContext = createContext<{
  titles: Titles;
  set: (path: string, title: string | null) => void;
} | null>(null);

const NONE: Titles = {};

/** Holds the record titles pages give their breadcrumbs (the shell wraps every page in it). */
export function BreadcrumbTitles({ children }: { children: ReactNode }) {
  const [titles, setTitles] = useState<Titles>(NONE);
  const set = useCallback((path: string, title: string | null) => {
    setTitles((current) => {
      if ((current[path] ?? null) === title) return current;
      const next = { ...current };
      if (title === null) delete next[path];
      else next[path] = title;
      return next;
    });
  }, []);
  const value = useMemo(() => ({ titles, set }), [titles, set]);
  return <TitlesContext.Provider value={value}>{children}</TitlesContext.Provider>;
}

/** The titles pages have set, by path. */
export function useBreadcrumbTitles(): Titles {
  return useContext(TitlesContext)?.titles ?? NONE;
}

/**
 * Names a breadcrumb after the record on screen ("Pricing" instead of "Edit"). Renders nothing.
 * `path` defaults to the current page; pass a parent's path to name that crumb instead. The page
 * on screen is also noted for the command menu's Recent list.
 */
export function BreadcrumbTitle({ title, path }: { title: string; path?: string }) {
  const pathname = usePathname();
  const set = useContext(TitlesContext)?.set;
  const at = path ?? pathname;
  const text = title.trim();
  useEffect(() => {
    if (!set || !text) return;
    set(at, text);
    return () => set(at, null);
  }, [set, at, text]);
  // The record on screen (not a parent crumb) goes in the command menu's Recent list.
  useEffect(() => {
    if (!path && text) rememberRecent({ url: pathname, title: text });
  }, [path, pathname, text]);
  return null;
}
