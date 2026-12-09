'use client';

import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { isTyping, useShortcutsSheet } from '@/components/app/shortcuts';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';
import { navLinks } from '@/config/nav-config';
import { searchContent } from '@/features/search/actions';
import type { SearchGroup } from '@/features/search/core';
import { goTarget, SEQUENCE_MS } from '@/lib/go-shortcuts';
import { readRecent, type RecentEntry } from '@/lib/recent';
import { statusOf, type StatusKey } from '@/lib/status';
import type { CreateItem, NavGroup, NavItem } from '@/types';

const MenuContext = createContext<{ open: () => void } | null>(null);

/** Opens the command menu (the header's search button uses it). */
export function useCommandMenu() {
  return useContext(MenuContext);
}

/** Every word typed appears in the text, in any order and case. */
function matches(text: string, query: string): boolean {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/** The words each status shows, for a found record's badge. */
const STATUS_WORDS: Record<StatusKey, ReturnType<typeof statusOf>> = {
  published: statusOf({ isLive: true, draft: null }),
  draft: statusOf({ isLive: false, draft: { status: 'draft', action: 'upsert', publishAt: null } }),
  modified: statusOf({
    isLive: true,
    draft: { status: 'draft', action: 'upsert', publishAt: null }
  }),
  scheduled: { key: 'scheduled', label: 'Scheduled', detail: 'Publishes at a set time.' },
  deleting: statusOf({
    isLive: true,
    draft: { status: 'draft', action: 'delete', publishAt: null }
  }),
  hidden: statusOf({ isLive: true, hidden: true, draft: null }),
  unpublished: statusOf({ isLive: false, draft: null })
};

/**
 * ⌘K: go anywhere, find any record by its title, create something, or switch the theme. With
 * nothing typed it shows the records opened lately. `g` then a letter jumps straight to a screen.
 */
export function CommandMenu({
  navGroups,
  createItems,
  siteUrl,
  children
}: {
  navGroups: NavGroup[];
  createItems: CreateItem[];
  siteUrl: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const shortcuts = useShortcutsSheet();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<SearchGroup[]>([]);
  const [searching, setSearching] = useState(false);
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const links = useMemo(() => navLinks(navGroups), [navGroups]);

  // Records, a moment after typing stops; an older answer never replaces a newer one.
  const asked = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const onQuery = (value: string) => {
    setQuery(value);
    window.clearTimeout(timer.current);
    const ticket = ++asked.current;
    const term = value.trim();
    if (term.length < 2) {
      setRecords([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timer.current = window.setTimeout(async () => {
      const res = await searchContent(term);
      if (ticket !== asked.current) return;
      setRecords(res.ok ? res.data : []);
      setSearching(false);
    }, 200);
  };

  const isOpen = useRef(false);
  const show = useCallback((next: boolean) => {
    isOpen.current = next;
    setOpen(next);
    if (next) {
      setRecent(readRecent());
      return;
    }
    asked.current++;
    window.clearTimeout(timer.current);
    setQuery('');
    setRecords([]);
    setSearching(false);
  }, []);

  // ⌘K anywhere; g then a letter when not typing.
  const pendingG = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey) {
        e.preventDefault();
        show(!isOpen.current);
        return;
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      const now = Date.now();
      if (pendingG.current && now - pendingG.current < SEQUENCE_MS) {
        pendingG.current = 0;
        const url = goTarget('g', e.key, links);
        if (url) {
          e.preventDefault();
          router.push(url);
        }
        return;
      }
      pendingG.current = e.key.toLowerCase() === 'g' ? now : 0;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [links, router, show]);

  const run = (action: () => void) => {
    show(false);
    action();
  };
  const go = (url: string) => run(() => router.push(url));

  const q = query.trim();
  const goTo = q ? links.filter((item) => matches(item.title, q)) : links;
  const create = createItems.filter((item) => !q || matches(`new ${item.title}`, q));
  const actions = [
    siteUrl
      ? {
          id: 'site',
          label: 'View site',
          icon: Icons.website,
          perform: () => window.open(siteUrl, '_blank', 'noopener')
        }
      : null,
    { id: 'light', label: 'Use light mode', icon: Icons.sun, perform: () => setTheme('light') },
    { id: 'dark', label: 'Use dark mode', icon: Icons.moon, perform: () => setTheme('dark') },
    {
      id: 'system',
      label: 'Match the system theme',
      icon: Icons.laptop,
      perform: () => setTheme('system')
    },
    shortcuts
      ? {
          id: 'shortcuts',
          label: 'Keyboard shortcuts',
          icon: Icons.keyboard,
          perform: shortcuts.open
        }
      : null,
    {
      id: 'logout',
      label: 'Sign out',
      icon: Icons.logout,
      perform: () => window.location.assign('/logout')
    }
  ].filter((a): a is NonNullable<typeof a> => a !== null && (!q || matches(a.label, q)));
  const sectionOf = (url: string): NavItem | undefined =>
    links.find((item) => item.url !== '#' && url.startsWith(`${item.url}/`));

  const value = useMemo(() => ({ open: () => show(true) }), [show]);

  return (
    <MenuContext.Provider value={value}>
      {children}
      <CommandDialog
        open={open}
        onOpenChange={show}
        title='Search and commands'
        description='Go anywhere, find a record by its title, or create something new.'
        className='sm:max-w-xl'
      >
        <Command shouldFilter={false} loop>
          <CommandInput
            value={query}
            onValueChange={onQuery}
            placeholder='Search pages, posts, leads… or type a command'
          />
          <CommandList className='max-h-[min(60vh,28rem)]'>
            <CommandEmpty>
              {searching ? 'Searching…' : q ? `Nothing matches “${q}”.` : 'Nothing here.'}
            </CommandEmpty>

            {!q && recent.length > 0 ? (
              <CommandGroup heading='Recent'>
                {recent.map((entry) => {
                  const section = sectionOf(entry.url);
                  const Icon = section?.icon ? Icons[section.icon] : Icons.history;
                  return (
                    <CommandItem
                      key={entry.url}
                      value={`recent ${entry.url}`}
                      onSelect={() => go(entry.url)}
                    >
                      <Icon />
                      <span className='truncate'>{entry.title}</span>
                      {section ? (
                        <span className='text-muted-foreground ml-auto shrink-0 text-xs'>
                          {section.title}
                        </span>
                      ) : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            {goTo.length > 0 ? (
              <CommandGroup heading='Go to'>
                {goTo.map((item) => {
                  const Icon = item.icon ? Icons[item.icon] : Icons.page;
                  return (
                    <CommandItem
                      key={item.url}
                      value={`go ${item.url}`}
                      onSelect={() => go(item.url)}
                    >
                      <Icon />
                      {item.title}
                      {item.shortcut ? (
                        <CommandShortcut className='flex gap-0.5'>
                          {item.shortcut.map((key) => (
                            <Kbd key={key}>{key.toUpperCase()}</Kbd>
                          ))}
                        </CommandShortcut>
                      ) : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            {records.map((group) => {
              const Icon = Icons[group.icon];
              return (
                <CommandGroup key={group.label} heading={group.label}>
                  {group.hits.map((hit) => (
                    <CommandItem
                      key={hit.url + hit.id}
                      value={`record ${group.label} ${hit.id}`}
                      onSelect={() => go(hit.url)}
                    >
                      <Icon />
                      <span className='grid min-w-0'>
                        <span className='truncate'>{hit.title}</span>
                        {hit.detail ? (
                          <span className='text-muted-foreground truncate text-xs'>
                            {hit.detail}
                          </span>
                        ) : null}
                      </span>
                      {hit.status ? (
                        <StatusBadge
                          status={STATUS_WORDS[hit.status]}
                          className='ml-auto h-5 px-1.5'
                        />
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}

            {create.length > 0 ? (
              <CommandGroup heading='Create'>
                {create.map((item) => {
                  const Icon = Icons[item.icon];
                  return (
                    <CommandItem
                      key={item.url}
                      value={`create ${item.url}`}
                      onSelect={() => go(item.url)}
                    >
                      <Icons.add />
                      New {item.title.toLowerCase()}
                      <Icon className='text-muted-foreground ml-auto' />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            {actions.length > 0 ? (
              <CommandGroup heading='Actions'>
                {actions.map((action) => (
                  <CommandItem
                    key={action.id}
                    value={`action ${action.id}`}
                    onSelect={() => run(action.perform)}
                  >
                    <action.icon />
                    {action.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
          <div className='text-muted-foreground flex items-center gap-3 border-t px-3 py-2 text-xs'>
            <span className='flex items-center gap-1'>
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> move
            </span>
            <span className='flex items-center gap-1'>
              <Kbd>↵</Kbd> open
            </span>
            <span className='flex items-center gap-1'>
              <Kbd>esc</Kbd> close
            </span>
            {searching ? <span className='ml-auto'>Searching…</span> : null}
          </div>
        </Command>
      </CommandDialog>
    </MenuContext.Provider>
  );
}
