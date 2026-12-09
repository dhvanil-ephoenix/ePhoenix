# CLAUDE.md

The content admin for the website (`@ephoenix/admin`). It is a Next.js 16 + shadcn/ui dashboard with Supabase auth, part of this Turborepo.

- **No brand literals in code.** The site name and any brand copy come from `site_settings`: server code uses `getSiteName()` / `adminTitle()` from `@/lib/site-settings`, and client components receive the values as props. Fallback copy stays neutral ("Admin", "the website").

## Key references

- **[AGENTS.md](./AGENTS.md)**: stack, structure, auth model, conventions, testing, how to add a feature
- **[README.md](./README.md)**: setup and commands
- **`packages/db`** (`@ephoenix/db`): migrations, seed, pgTAP tests, generated types, Supabase clients and shared queries

## Critical conventions

- **Auth:**
  - Every `/dashboard` page and every server action starts with `await requireAdmin()` (`@/lib/auth`).
  - Only `/login` and `/logout` are public (`src/proxy.ts`).
  - Link to `/logout` with a plain `<a>`, never `<Link>`.
- **Supabase:**
  - Server: `createClient()` from `@/lib/supabase/server`.
  - Client components: `createBrowserClient()` from `@ephoenix/db/browser`.
  - Never use a service-role key in the admin. RLS is the authority.
- **React Query** for client data: `void queryClient.query(...).catch(noop)` on the server + `useSuspenseQuery` on the client, `useMutation` for writes, `HydrationBoundary` + `dehydrate`, `<Suspense fallback>`.
- **nuqs** for URL search params: the server parses `searchParams` (`parseListParams()` for lists), the client uses `useQueryStates`.
- **UI:** shadcn/ui on Base UI only. Reuse the shared parts in `@/components/app` (`StatusBadge`, `EmptyState`, `ConfirmDialog`, `IconTile`, `ListSearch`) and `EntityTable` for lists; destructive actions always ask first.
- **Icons:** only import from `@/components/icons`, never from `@tabler/icons-react` directly.
- **Forms:** `useAppForm` from `@/lib/form` + `form.AppField` with the field components in `@/components/forms/fields`; form-level Zod `onSubmit` validators.
- **Page headers:** use `PageContainer` props (`pageTitle`, `pageDescription`, `pageHeaderAction`, `pageTabs`).
- **Formatting:** single quotes, JSX single quotes, no trailing comma, 2-space indent.
