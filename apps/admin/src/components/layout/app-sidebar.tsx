'use client';

import type { AdminRole } from '@ephoenix/db';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useSyncExternalStore } from 'react';
import { useShortcutsSheet } from '@/components/app/shortcuts';
import { Icons } from '@/components/icons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { CreateItem, NavGroup, NavItem, ShellCounts } from '@/types';

/** The current item: a tint of the accent and the accent's own colour, never a solid block. */
const ITEM =
  'text-sidebar-foreground/85 hover:text-sidebar-foreground data-active:bg-primary/10 data-active:text-primary data-active:font-medium';

export interface SidebarUser {
  email: string;
  role: AdminRole;
}

export default function AppSidebar({
  siteName,
  logo,
  siteUrl,
  user,
  navGroups,
  createItems,
  counts
}: {
  /** From site_settings; null when it could not be read. */
  siteName: string | null;
  logo: { url: string; alt: string } | null;
  siteUrl: string | null;
  user: SidebarUser;
  navGroups: NavGroup[];
  createItems: CreateItem[];
  counts: ShellCounts;
}) {
  const pathname = usePathname();
  const title = siteName ?? 'Admin';

  return (
    <Sidebar collapsible='icon'>
      <SidebarHeader className='gap-1 pb-1'>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              tooltip={title}
              render={<Link href='/dashboard/overview' aria-label={`${title}, overview`} />}
            >
              <SiteMark name={title} logo={logo} />
              <span className='grid min-w-0 leading-tight'>
                <span className='truncate font-semibold'>{title}</span>
                {siteName ? (
                  <span className='text-muted-foreground truncate text-xs'>Admin</span>
                ) : null}
              </span>
            </SidebarMenuButton>
            {siteUrl ? (
              <SidebarMenuAction
                render={
                  <a href={siteUrl} target='_blank' rel='noreferrer' aria-label='View site' />
                }
                title='View site'
              >
                <Icons.externalLink />
              </SidebarMenuAction>
            ) : null}
          </SidebarMenuItem>
          {createItems.length ? (
            <SidebarMenuItem>
              <CreateMenu items={createItems} />
            </SidebarMenuItem>
          ) : null}
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className='py-1'>
        {navGroups.map((group) => (
          <NavSection key={group.label} group={group} pathname={pathname} counts={counts} />
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <UserMenu user={user} siteUrl={siteUrl} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** The site's logo, or its initial on the accent, as the sidebar's mark. */
function SiteMark({ name, logo }: { name: string; logo: { url: string; alt: string } | null }) {
  if (logo) {
    return (
      <span className='bg-background flex aspect-square size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border p-1'>
        {/* A media URL of any size: the browser scales it, no optimiser needed. */}
        {/* oxlint-disable-next-line nextjs/no-img-element -- see above */}
        <img src={logo.url} alt='' className='max-h-full max-w-full object-contain' />
      </span>
    );
  }
  return (
    <span
      aria-hidden='true'
      className='bg-primary text-primary-foreground flex aspect-square size-8 shrink-0 items-center justify-center rounded-md text-sm font-semibold'
    >
      {name.trim().charAt(0).toUpperCase() || 'A'}
    </span>
  );
}

/** "New…": every kind of thing that can be made, each opening its blank editor. */
function CreateMenu({ items }: { items: CreateItem[] }) {
  const { isMobile } = useSidebar();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            tooltip='New…'
            className='text-sidebar-foreground/85 data-popup-open:bg-sidebar-accent border-sidebar-border border bg-transparent'
          />
        }
      >
        <Icons.add />
        <span>New…</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? 'bottom' : 'right'}
        align='start'
        sideOffset={isMobile ? 4 : 8}
        className='w-56'
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Create</DropdownMenuLabel>
          {items.map((item) => {
            const Icon = Icons[item.icon];
            return (
              <DropdownMenuItem
                key={item.url}
                render={<Link href={item.url} aria-label={`New ${item.title.toLowerCase()}`} />}
              >
                <Icon />
                {item.title}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* Which sections and folders are folded, kept in this browser across visits. */
const FOLD_KEY = 'admin:nav-folded';
const foldListeners = new Set<() => void>();

function readFolded(): string {
  try {
    return localStorage.getItem(FOLD_KEY) ?? '[]';
  } catch {
    return '[]';
  }
}

function subscribeFolded(onChange: () => void) {
  foldListeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    foldListeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Whether `id` is folded, and a setter that remembers it. Open until folded. */
function useFolded(id: string): [boolean, (folded: boolean) => void] {
  const raw = useSyncExternalStore(subscribeFolded, readFolded, () => '[]');
  const folded = (JSON.parse(raw) as string[]).includes(id);
  const set = useCallback(
    (next: boolean) => {
      const list = new Set(JSON.parse(readFolded()) as string[]);
      if (next) list.add(id);
      else list.delete(id);
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify([...list]));
      } catch {
        // Private mode: the fold just isn't remembered.
      }
      for (const listener of foldListeners) listener();
    },
    [id]
  );
  return [folded, set];
}

function NavSection({
  group,
  pathname,
  counts
}: {
  group: NavGroup;
  pathname: string;
  counts: ShellCounts;
}) {
  const { state, isMobile } = useSidebar();
  const [folded, setFolded] = useFolded(`group:${group.label}`);
  // The icon rail shows every item: its headings are hidden, so nothing could unfold them.
  const open = !folded || (state === 'collapsed' && !isMobile);

  return (
    <Collapsible open={open} onOpenChange={(next) => setFolded(!next)}>
      <SidebarGroup className='py-1'>
        <SidebarGroupLabel
          render={<CollapsibleTrigger />}
          className='group/label hover:text-sidebar-foreground w-full cursor-pointer text-xs font-medium'
        >
          {group.label}
          <Icons.chevronRight className='ml-auto size-3.5 opacity-0 transition-[transform,opacity] group-hover/label:opacity-100 group-focus-visible/label:opacity-100 group-data-panel-open/label:rotate-90' />
        </SidebarGroupLabel>
        <CollapsibleContent>
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => (
                <NavEntry key={item.title} item={item} pathname={pathname} counts={counts} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

function isActivePath(pathname: string, url: string) {
  return pathname === url || (url !== '/' && url !== '#' && pathname.startsWith(`${url}/`));
}

function NavEntry({
  item,
  pathname,
  counts
}: {
  item: NavItem;
  pathname: string;
  counts: ShellCounts;
}) {
  const { state, isMobile } = useSidebar();
  const [folded, setFolded] = useFolded(`folder:${item.title}`);
  const Icon = item.icon ? Icons[item.icon] : Icons.page;
  const children = item.items ?? [];

  if (children.length === 0) {
    const active = isActivePath(pathname, item.url);
    const count = item.count ? counts[item.count] : 0;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={
            <Link
              href={item.url}
              aria-label={item.title}
              aria-current={active ? 'page' : undefined}
            />
          }
          tooltip={count ? `${item.title} (${count})` : item.title}
          isActive={active}
          className={ITEM}
        >
          <Icon />
          <span>{item.title}</span>
        </SidebarMenuButton>
        {count > 0 ? (
          <SidebarMenuBadge
            className='text-muted-foreground tabular-nums'
            aria-label={`${count} ${item.count === 'leads' ? 'new' : 'waiting'}`}
          >
            {count > 99 ? '99+' : count}
          </SidebarMenuBadge>
        ) : null}
      </SidebarMenuItem>
    );
  }

  const hasActiveChild = children.some((child) => isActivePath(pathname, child.url));

  // The icon rail hides a folder's links, so they open in a menu beside it instead.
  if (state === 'collapsed' && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                tooltip={item.title}
                isActive={hasActiveChild}
                className={cn(ITEM, 'data-popup-open:bg-sidebar-accent')}
              />
            }
          >
            <Icon />
            <span>{item.title}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent side='right' align='start' sideOffset={8} className='w-56'>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
              {children.map((child) => {
                const ChildIcon = child.icon ? Icons[child.icon] : Icons.page;
                const active = isActivePath(pathname, child.url);
                return (
                  <DropdownMenuItem
                    key={child.title}
                    render={
                      <Link
                        href={child.url}
                        aria-label={child.title}
                        aria-current={active ? 'page' : undefined}
                      />
                    }
                  >
                    <ChildIcon />
                    {child.title}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <Collapsible
      open={hasActiveChild || !folded}
      onOpenChange={(next) => setFolded(!next)}
      render={<SidebarMenuItem />}
    >
      <CollapsibleTrigger
        render={
          <SidebarMenuButton tooltip={item.title} className={cn(ITEM, 'group/collapsible')} />
        }
      >
        <Icon />
        <span>{item.title}</span>
        <Icons.chevronRight className='text-muted-foreground ml-auto transition-transform duration-200 group-data-panel-open/collapsible:rotate-90' />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {children.map((child) => {
            const active = isActivePath(pathname, child.url);
            return (
              <SidebarMenuSubItem key={child.title}>
                <SidebarMenuSubButton
                  render={
                    <Link
                      href={child.url}
                      aria-label={child.title}
                      aria-current={active ? 'page' : undefined}
                    />
                  }
                  isActive={active}
                  className={ITEM}
                >
                  <span>{child.title}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

const ROLE_NAMES: Record<AdminRole, string> = { owner: 'Owner', editor: 'Editor' };

/** Who is signed in: account, theme, shortcuts and sign out. */
function UserMenu({ user, siteUrl }: { user: SidebarUser; siteUrl: string | null }) {
  const { isMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const shortcuts = useShortcutsSheet();
  const name = user.email.split('@')[0] ?? user.email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size='lg'
            tooltip={user.email}
            className='data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground'
          />
        }
      >
        <Avatar className='size-8 rounded-md'>
          <AvatarFallback className='bg-primary/10 text-primary rounded-md text-xs font-semibold'>
            {name.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className='grid min-w-0 leading-tight'>
          <span className='truncate text-sm font-medium'>{name}</span>
          <span className='text-muted-foreground truncate text-xs'>{ROLE_NAMES[user.role]}</span>
        </span>
        <Icons.chevronsUpDown className='text-muted-foreground ml-auto size-4' />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? 'bottom' : 'right'}
        align='end'
        sideOffset={isMobile ? 4 : 8}
        className='w-64'
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className='grid gap-0.5 py-1.5'>
            <span className='text-foreground truncate text-sm font-medium'>{user.email}</span>
            <span>{ROLE_NAMES[user.role]}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={<Link href='/dashboard/account' aria-label='Account and password' />}
          >
            <Icons.account />
            Account and password
          </DropdownMenuItem>
          {siteUrl ? (
            <DropdownMenuItem
              render={<a href={siteUrl} target='_blank' rel='noreferrer' aria-label='View site' />}
            >
              <Icons.website />
              View site
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Icons.brightness />
              Theme
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={theme ?? 'system'} onValueChange={setTheme}>
                <DropdownMenuRadioItem value='light'>
                  <Icons.sun />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value='dark'>
                  <Icons.moon />
                  Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value='system'>
                  <Icons.laptop />
                  Match the system
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {shortcuts ? (
            <DropdownMenuItem onClick={shortcuts.open}>
              <Icons.keyboard />
              Keyboard shortcuts
              <DropdownMenuShortcut>?</DropdownMenuShortcut>
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* A plain link on purpose: /logout is a route handler that clears the session, and a
            prefetching <Link> would sign the user out. */}
        {/* oxlint-disable-next-line next/no-html-link-for-pages -- see above */}
        <DropdownMenuItem render={<a href='/logout' aria-label='Sign out' />}>
          <Icons.logout />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
