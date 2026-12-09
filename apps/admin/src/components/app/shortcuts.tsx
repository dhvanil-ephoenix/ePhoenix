'use client';

import { useTheme } from 'next-themes';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { navLinks } from '@/config/nav-config';
import { startThemeTransition } from '@/lib/theme-transition';
import type { NavGroup } from '@/types';

const ShortcutsContext = createContext<{ open: () => void } | null>(null);

/** Opens the keyboard shortcuts sheet (the user menu and the header's help button use it). */
export function useShortcutsSheet() {
  return useContext(ShortcutsContext);
}

/** Typing in a field, so a single-key shortcut must not fire. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    Boolean(el?.isContentEditable)
  );
}

const GENERAL: [keys: string[], label: string][] = [
  [['⌘', 'K'], 'Search, go anywhere, create'],
  [['⌘', 'B'], 'Show or hide the sidebar'],
  [['⌘', '⇧', 'D'], 'Light or dark'],
  [['?'], 'This list']
];

const EDITING: [keys: string[], label: string][] = [
  [['⌘', 'S'], 'Save'],
  [['Esc'], 'Close a dialog or menu']
];

/**
 * The shell's own keys: `?` opens the shortcuts sheet and ⌘⇧D switches light and dark. The sheet
 * lists them with the `g`-then-letter jumps from the navigation.
 */
export function Shortcuts({ navGroups, children }: { navGroups: NavGroup[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTyping(e.target)) return;
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'd' && e.shiftKey && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        startThemeTransition(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resolvedTheme, setTheme]);

  const jumps = useMemo(
    () =>
      navLinks(navGroups).flatMap((item) =>
        item.shortcut ? [[item.shortcut.map((k) => k.toUpperCase()), item.title] as const] : []
      ),
    [navGroups]
  );
  const value = useMemo(() => ({ open: () => setOpen(true) }), []);

  return (
    <ShortcutsContext.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>
              On Windows and Linux, use Ctrl where this says ⌘. Letters do nothing while you type in
              a field.
            </DialogDescription>
          </DialogHeader>
          <div className='grid gap-6 sm:grid-cols-2'>
            <div className='grid content-start gap-5'>
              <ShortcutList title='General' rows={GENERAL} />
              <ShortcutList title='Editing' rows={EDITING} />
            </div>
            <ShortcutList title='Go to' rows={jumps} then />
          </div>
        </DialogContent>
      </Dialog>
    </ShortcutsContext.Provider>
  );
}

function ShortcutList({
  title,
  rows,
  then = false
}: {
  title: string;
  rows: readonly (readonly [readonly string[], string])[];
  /** Keys pressed one after the other (G, then O), not together. */
  then?: boolean;
}) {
  return (
    <section aria-label={title}>
      <h3 className='text-muted-foreground mb-2 text-xs font-medium'>{title}</h3>
      <dl className='grid gap-1.5 text-sm'>
        {rows.map(([keys, label]) => (
          <div key={label} className='flex items-center justify-between gap-4'>
            <dt>{label}</dt>
            <dd>
              <KbdGroup>
                {keys.map((key, i) => (
                  <span key={key + i} className='inline-flex items-center gap-1'>
                    {then && i > 0 ? (
                      <span className='text-muted-foreground text-xs'>then</span>
                    ) : null}
                    <Kbd>{key}</Kbd>
                  </span>
                ))}
              </KbdGroup>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
