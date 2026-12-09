'use client';
import { useShortcutsSheet } from '@/components/app/shortcuts';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebar } from '@/components/ui/sidebar';
import type { NavGroup } from '@/types';
import { Breadcrumbs } from '../breadcrumbs';
import SearchInput from '../search-input';

/** The top bar: the sidebar toggle and where you are; search and help on the right. */
export default function Header({ navGroups }: { navGroups?: NavGroup[] }) {
  const { toggleSidebar, open, openMobile, isMobile } = useSidebar();
  const shortcuts = useShortcutsSheet();
  const expanded = isMobile ? openMobile : open;
  return (
    <header className='bg-background/85 sticky top-0 z-20 flex h-(--app-header) shrink-0 items-center justify-between gap-2 border-b px-3 backdrop-blur-md md:px-4'>
      <div className='flex min-w-0 items-center gap-1.5'>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label='Toggle sidebar'
                aria-expanded={expanded}
                onClick={toggleSidebar}
              />
            }
          >
            <Icons.panelLeft />
          </TooltipTrigger>
          <TooltipContent>{expanded ? 'Hide' : 'Show'} the sidebar (⌘B)</TooltipContent>
        </Tooltip>
        <span className='bg-border h-4 w-px' aria-hidden='true' />
        <Breadcrumbs navGroups={navGroups} />
      </div>

      <div className='flex items-center gap-1'>
        <SearchInput />
        {shortcuts ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Keyboard shortcuts'
                  onClick={shortcuts.open}
                  className='hidden sm:inline-flex'
                />
              }
            >
              <Icons.keyboard />
            </TooltipTrigger>
            <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </header>
  );
}
