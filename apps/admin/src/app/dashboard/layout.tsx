import { BreadcrumbTitles } from '@/components/app/breadcrumb-title';
import { Shortcuts } from '@/components/app/shortcuts';
import { CommandMenu } from '@/components/command-menu/command-menu';
import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { createItemsFor, navGroupsFor } from '@/config/nav-config';
import { requireAdmin } from '@/lib/auth';
import { getShellCounts } from '@/lib/shell-counts';
import { getSiteLogo, getSiteName } from '@/lib/site-settings';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';

export const metadata: Metadata = {
  title: 'Dashboard',
  robots: {
    index: false,
    follow: false
  }
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Gate the whole /dashboard segment: signed in and listed in public.admins.
  // Pages call requireAdmin() too, because layouts don't always re-render
  // when pages do; the lookup is cached per request.
  const [{ user, role }, siteName, logo, counts, cookieStore] = await Promise.all([
    requireAdmin(),
    getSiteName(),
    getSiteLogo(),
    getShellCounts(),
    cookies()
  ]);
  const navGroups = navGroupsFor(role);
  const createItems = createItemsFor(role);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? null;
  // Open until someone closes it (the sidebar remembers that in its cookie).
  const defaultOpen = cookieStore.get('sidebar_state')?.value !== 'false';
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <Shortcuts navGroups={navGroups}>
        <CommandMenu navGroups={navGroups} createItems={createItems} siteUrl={siteUrl}>
          <BreadcrumbTitles>
            <a
              href='#main-content'
              className='bg-background ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:ring-2'
            >
              Skip to content
            </a>
            <AppSidebar
              siteName={siteName}
              logo={logo}
              siteUrl={siteUrl}
              user={{ email: user.email ?? '', role }}
              navGroups={navGroups}
              createItems={createItems}
              counts={counts}
            />
            <SidebarInset id='main-content' tabIndex={-1} className='scroll-mt-(--app-header)'>
              <Header navGroups={navGroups} />
              {children}
            </SidebarInset>
          </BreadcrumbTitles>
        </CommandMenu>
      </Shortcuts>
    </SidebarProvider>
  );
}
