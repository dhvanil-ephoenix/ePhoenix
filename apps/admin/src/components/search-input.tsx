'use client';
import { useCommandMenu } from '@/components/command-menu/command-menu';
import { Icons } from '@/components/icons';
import { Kbd } from '@/components/ui/kbd';

/** Opens the command menu: a search field on wider screens, a search button on phones. */
export default function SearchInput() {
  const menu = useCommandMenu();
  return (
    <button
      type='button'
      onClick={menu?.open}
      aria-label='Search or jump to'
      aria-keyshortcuts='Meta+K Control+K'
      className='text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex size-8 items-center justify-center gap-2 rounded-md text-sm transition-colors focus-visible:ring-[3px] focus-visible:outline-none md:h-8 md:w-56 md:justify-start md:border md:px-2.5 lg:w-72'
    >
      <Icons.search className='size-4 shrink-0' aria-hidden='true' />
      <span className='hidden flex-1 text-left md:inline'>Search or jump to…</span>
      <Kbd className='hidden md:inline-flex'>⌘K</Kbd>
    </button>
  );
}
