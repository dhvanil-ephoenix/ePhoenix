'use client';

import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Icons } from '@/components/icons';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * A list's search box: it searches as you type (a moment after typing stops), keeps the search in
 * the URL's `q` and goes back to the first page. Other search params stay as they are.
 */
export function ListSearch({
  label,
  placeholder,
  className
}: {
  /** What it searches, for screen readers ("Search name, email or company"). */
  label: string;
  placeholder: string;
  className?: string;
}) {
  const [loading, startTransition] = useTransition();
  const [{ q }, setUrl] = useQueryStates(
    { q: parseAsString.withDefault(''), page: parseAsInteger },
    { shallow: false, clearOnDefault: true, history: 'replace', startTransition }
  );
  const [text, setText] = useState(q);
  const sent = useRef(q);
  useEffect(() => {
    if (text === sent.current) return;
    const timer = window.setTimeout(() => {
      sent.current = text;
      void setUrl({ q: text.trim() || null, page: null });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, setUrl]);

  return (
    <div className={cn('relative w-full sm:w-72', className)}>
      {loading ? (
        <Icons.spinner className='text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2 animate-spin' />
      ) : (
        <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
      )}
      <Input
        type='search'
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={placeholder}
        className='pl-8'
      />
    </div>
  );
}
