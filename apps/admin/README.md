# Admin

The content admin for the website (`@ephoenix/admin`). It is a Next.js 16 dashboard on shadcn/ui and Tailwind CSS v4, with Supabase Auth, and runs on **http://localhost:3100**.

It is part of this Turborepo:

| Package | What it is |
|---|---|
| `apps/admin` | This app |
| `apps/web` | The public site (`@ephoenix/web`, port 3101) |
| `packages/db` | `@ephoenix/db`: Supabase migrations, seed, pgTAP tests, generated types, typed clients and shared queries |

## What it does today

- **Sign-in** with email and password. Sign-up is disabled; admins are the users listed in `public.admins`, with the role `owner` or `editor`. Owners invite people from **Users & roles**.
- **Publishing:** every save is a draft. Each change can then be published now, scheduled, previewed on the public site or discarded. **History** keeps every published version, and **Restore** turns one back into a draft.
- **Settings:** site name, tagline, contact details (with a structured address), social links, search defaults, logo, share image and theme colours, with a live WCAG contrast check.
- **Navigation** and **Footer** builders: reorder with the arrows, nest groups for the mega-menu.
- **Media:** upload images (alt text required), see where each is used, delete only what is unused.
- **Pages:** build each page from sections (hero, logos, stats, highlights, cards, process, text and image, quote, testimonials, FAQ, team, call to action, rich text, lead form). Add, reorder, hide and duplicate sections, set search and sharing fields with a search-result preview, and open the device preview tab to see the page as you type on phone, tablet, laptop and desktop at once.
- **Content:** testimonials, FAQs, clients, stats, team members and authors, used by the page sections.
- **Overview** (`/dashboard/overview`) shows the signed-in admin and the site name read from `site_settings`.
- **Names from the database:** the site name in the page titles, sign-in card, sidebar and overview comes from `site_settings`, never from code.
- **The dashboard shell:** sidebar, header with breadcrumbs, ⌘K command menu, light/dark mode and admin colour themes.

The content modules are added on top of this shell.

## Setup

From the repo root:

```sh
corepack enable pnpm
pnpm install
pnpm db:start                         # local Supabase (API on 127.0.0.1:54721, Studio on :54723)
pnpm db:reset                         # applies migrations + seed.sql
cp .env.example apps/admin/.env.local # then paste the anon key (and, for invitations, the service role key) from `pnpm db:status`
pnpm --filter @ephoenix/db db:secrets # lets publishing tell the public site to refresh (re-run after db:reset)
pnpm --filter @ephoenix/admin dev     # http://localhost:3100
```

Local logins from `packages/db/supabase/seed.sql`:

| Email | Password | Access |
|---|---|---|
| `admin@local.test` | `admin12345` | Admin (owner) |
| `nonadmin@local.test` | `nonadmin12345` | Signed in, but not an admin: rejected at the door |

## Scripts

| Script | What it runs |
|---|---|
| `pnpm dev` | `next dev -p 3100` |
| `pnpm lint` | oxlint (root config plus `apps/admin/.oxlintrc.json`) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest unit tests (`src/**/*.test.ts`) |
| `pnpm test:e2e` | Playwright auth flows (`e2e/`). It needs the local stack and seed, and reuses a running dev server. |

## How auth works

1. **`src/proxy.ts`** refreshes the session on every request and sends signed-out visitors to `/login`.
2. **`requireAdmin()`** (`src/lib/auth.ts`) runs in the dashboard layout, in every page and in every server action. It checks the user **and** their `public.admins` row.
3. A signed-in user who is not an admin is signed out at `/logout?error=not-admin` and sees a notice on `/login`.
4. All data access runs under Postgres row-level security as the signed-in user.

See [AGENTS.md](./AGENTS.md) for the conventions and the steps to add a feature.

## Credits

Based on [next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) by Kiran, under the MIT License (see `LICENSE`).
