# AGENTS.md: the admin

Reference for AI coding agents working in `apps/admin`. It complements [README.md](./README.md).

---

## Project overview

`@ephoenix/admin` is the content admin for the website. It lives in this Turborepo next to:

- `apps/web`: the public site (`@ephoenix/web`)
- `packages/db`: the database package (`@ephoenix/db`)

The admin started from [Kiranism/next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) at commit `47da494b89e330d884a0f9b5c37a605fbabb3987` (MIT, see `LICENSE`).

What was removed:

- Clerk, Sentry and the AI SDK
- every demo feature and its mock API

What was kept:

- the dashboard shell
- the UI kit
- the form and table infrastructure

Authentication is Supabase Auth: email and password, with sign-up disabled. Admins are listed in `public.admins`.

**Current scope (Phase 1):**

- sign-in, sign-out, invitations and the route guard;
- **Publishing**: every change is a draft first; publish now, schedule, preview, discard, history and restore;
- **Settings**: identity, contact (structured address), socials, search defaults, logo and share image, theme colours with a live WCAG contrast check;
- **Navigation** (header and mega-menu builder) and **Footer**;
- **Media** library: signed uploads, required alt text, usage, delete blocked while in use;
- **Users & roles** (owners only);
- **Pages** with the **page builder**: add a component from a searchable picker (blocks by category, plus section templates), section cards that fold, reorder (⋯ menu or drag), hide, duplicate, delete (asks first); block forms from FieldDefs; media and searchable reference pickers; rich text (Lexical); SEO fields with a search-result preview; a **device preview tab** (Preview): the form as you type on phone, tablet, laptop and desktop side by side, nothing saved;
- **Content** collections: testimonials, FAQs, clients, stats, team, authors (`/dashboard/content/<type>`).
- **Catalogue** (`/dashboard/catalog/<type>`): service categories, services, industries, case studies (with a facts editor), blog posts (Lexical body, author or the organisation, tags, publish date) and tags. Services, industries and case studies use the section builder; relation pickers for industries, services and tags; a notice when a published slug changes (the old address redirects automatically).
- **Leads** (`/dashboard/leads`): filtered, searched and paged in SQL; status and notes through `update_lead`; CSV export at `/dashboard/leads/export` (server-side, formula-safe). `/api/hooks/lead` receives the database's new-lead POST (`x-lead-secret`, constant-time) and emails the recipient from Settings via SMTP.
- **SEO** (`/dashboard/seo`): checklist scores per page type (`features/seo/checklist.ts`), a detail view with search and social previews, orphan pages and broken links (`seo_report()`), and a redirects manager (through the queue).

## How publishing works

1. An edit screen renders an `EDITABLE` entry (`src/features/publishing/entities.ts`): its `FieldDef[]` from `@ephoenix/content`, its stored schema and its queue key.
2. Every button saves first: `saveDraft` / `saveAndPublish` / `saveAndSchedule` / `saveAndPreview` (`src/features/publishing/actions.ts`).
   - The server validates the form values again (`buildPayload`: `schemaFor(fields)`, then the entity schema).
   - It then calls the RPC `save_draft`, which keeps **one open draft per entity** and checks the payload once more in SQL.
3. `apply_publish(queue_id)` is the only writer of live rows. It records a revision, then pg_net POSTs `{tags}` to the public site's `/api/revalidate`.
4. **Schedule** creates one pg_cron job for that item, which runs once and removes itself.
5. **Preview** mints a 30-minute token for that one draft (only its hash is stored) and opens `<site>/api/preview?token=…`. The site swaps the token for an httpOnly cookie.
6. **Restore** (History tab) copies a past revision into a new draft. Nothing goes live until it is published.
7. **The device preview** (the Preview button, its own tab) does not save at all; see _Live preview_ below. "Preview draft in a new tab" (in the Publish menu) is step 5.

Pages and collections are **keyed**: the queue's entity key is the row id. `/new` screens pick the id up front (`randomUUID()`), so saving twice never makes two rows; after the first save the screen moves to `/<id>`. **Delete** queues a delete and publishes it.

To make something new editable, add an `EDITABLE` entry (or a collection in `@ephoenix/content`'s `collections`), an entity type in SQL (`_validate_payload`, `_apply_entity`) and a screen that renders `<EntityEditor kind='…' entityKey='…' />`.

## Page builder

- `src/features/pages/components/page-builder.tsx`: one TanStack form with `{title, path, seo, sections: [{id, type, hidden, data}]}`. Each section's `data` uses its block's FieldDefs (`FieldsRenderer` with the prefix `sections[i].data.`). Form validation is `schemaFor(pageMetaFields)` plus a discriminated union of every block's `schemaFor(fields)`; the server rebuilds the payload with `buildPayload('page', …)` and `pageDraftSchema`.
- Components: `src/features/pages/block-meta.ts` gives every block and custom element its picker tile (icon, colour, category, one-line description) and `sectionSummary()` (the line under a section's name). A block missing from it fails `block-meta.test.ts`.
- `SectionCard` (`components/section-card.tsx`) is one section: grip, tile, name and summary, chips for its design choices (`designChips()` in `block-meta.ts`), Duplicate / Hide / Delete on hover or focus, Move and Save as a template in its ⋯ menu.
- An open section has two tabs (`components/section-tabs.tsx`): **Content** (its fields but `design`; a custom section's builder without its Look) and **Design** (a custom section's Look, then the `design` group's options, flattened). Every block's `design` group comes from `designOf()` in `packages/content/src/design.ts`: tone, spacing, heading layout and layout are selects with `display: 'segmented'` (rendered by `SegmentedField`, a single-choice toggle group whose first button is the empty, as-designed choice), plus the jump-nav label. All are nullable: null keeps the section as designed, and the site adds no wrapper for it. `ComponentPicker` (`features/editor/component-picker.tsx`) is the "Add a component" dialog, also used for elements in `custom-builder.tsx`.
- Reference pickers: `src/features/collections/components/ref-field.tsx` (one) and `refs-field.tsx` (ordered, add/remove/reorder), both over `RefPicker`, a searchable popover (`Popover` + `Command`) fed by `listRefOptions()`.
- Rich text: `src/components/lexical/*` (toolbar: bold, italic, code, H2–H4, quote, lists, link) with `src/lib/lexical/normalize.ts` keeping pasted content inside `richTextSchema`.

## Live preview

The **Preview** button of a sectioned editor (`PageBuilder`) opens the device preview tab, `/preview/<kind>/<key>` (`src/app/preview/`, outside the dashboard). It renders the editor's current form values on the site without saving, on several devices at once, in about 0.2–0.3 s:

1. **Editor tab → preview tab.** The editor sends `livePreviewDoc()` of the form 200 ms after the last change over a `BroadcastChannel` named `previewChannelName(kind, key)` (`src/features/preview/channel.ts`, `use-preview-channel.ts`). It answers the tab's `hello`, sends a heartbeat (the tab shows "Editor closed" when it stops) and `bye` on close. Nothing secret travels on it. With no editor open the tab shows the saved version (draft, else live).
2. **Preview tab → site frames.** Each device is an iframe of `<site>/preview/live` at the device's real CSS width (`PREVIEW_DEVICES`: phone 390, tablet 820, laptop 1280, desktop 1440, plus a custom width), scaled together to fit. `useFrameRender` (over `FrameLink`, `frame-link.ts`) posts `{type: 'render', seq, session, kind, doc}` once the frame says `ready`; the site's server action `renderLivePreview` checks the session and the doc, renders with the normal block components, swaps the result in and answers `{type: 'rendered', seq, ok}`. Only the newest request counts. `livePreviewDoc()` sends hidden sections as markers and replaces invalid ones with a notice, so one bad section never blanks the page.
3. **The session** is an HMAC token (`signPreviewSession` in `@ephoenix/content/live-preview`) minted once per tab by `mintLivePreviewSession` after `requireAdmin()` (`useLiveSession`), shared by every frame, valid for 30 minutes, renewed before it runs out, and carried in each message, not a cookie.
4. **Origins.** Both sides check every message: the site against `NEXT_PUBLIC_ADMIN_URL` and the parent window, the admin against the origin of `NEXT_PUBLIC_SITE_URL` and the frame's window.
5. **The site's `EditBridge`** reports where the reader is (`scroll`: a section and how far into it, `lib/preview-scroll.ts`, found by the sections' heading ids) so the tab can move the other devices to the same place (Sync scroll), applies `scrollTo`, and in Pick mode (or with Alt) sends `select-section`; a click on a custom section's part sends `select`. The tab passes picks to the editor, which opens that section.
6. **Share draft** in the tab asks the editor to save a draft (`saveAndPreview`) and send back its 30-minute `/api/preview` link.

The site must allow being framed by the admin origin (CSP `frame-ancestors`).

## Editor screens

Every edit screen (`PageBuilder` and `EntityEditor`) has the same layout, from `src/features/editor/`:

- `EditorHeader`: back link, title, status (`EntryStatus`: Draft, Published, Modified, Scheduled, Deleting), "Unsaved changes", **Save**, and **Publish** with a menu for Preview draft in a new tab, Schedule…, Unschedule, Discard draft… and Delete…. Discard and Delete ask first (`ConfirmDialog`). ⌘/Ctrl S saves.
- `EditorLayout`: fields in the main column, and a side panel (`PanelCard`s for Entry, address and search, heading outline, History).
- **Unsaved changes:** `useUnsavedGuard` (in the header) asks before a reload, closing the tab or following any link in the admin while the form is dirty. `markSaved()` resets the form to what was saved, because publishing an item that is already live does not remount the editor.
- `data-editor-ready` is set on the header once it has hydrated. End-to-end tests wait for it, because text typed before React hydrates a controlled input is lost.

## Technology stack

- **Framework:** Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript 7 (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`).
- **UI:** shadcn/ui (base-nova) on Base UI (`@base-ui/react`), and nothing else: one set of parts for every screen. Tailwind CSS v4, OKLCH theme tokens in `src/styles/admin-theme.css`, Geist Sans and Mono, tabler icons through `@/components/icons`.
  - One theme with light and dark (next-themes). Its accent is the site's brand colour: `brandPalette()` (`src/lib/brand.ts`) turns `site_settings.theme` into `--brand` values with readable text on them, set on `<html>` by the root layout.
  - Status colours are tokens (`--status-live`, `-draft`, `-changed`, `-scheduled`, `-danger`; `bg-status-*` in classes), never literal greens or ambers.
- **Forms:** TanStack Form (`createFormHook`) + Zod 4.
- **Data:** Supabase via `@ephoenix/db` (typed clients and queries), TanStack Query for client data, nuqs for URL state.
- **Command menu:** `src/components/command-menu/` on cmdk (`ui/command.tsx`), ⌘K / Ctrl K: Recent, Go to, Records (the `searchContent()` server action in `features/search/`), Create and Actions. `g` then a letter goes to a screen (`shortcut` in `nav-config.ts`); `?` lists the shortcuts.
- **Tooling:** pnpm workspaces + Turborepo, oxlint, oxfmt, Vitest, Playwright.

## Project structure

```
apps/admin/
├── e2e/                      # Playwright specs (auth flows)
├── public/
├── src/
│   ├── app/
│   │   ├── auth/confirm/     # Invitation links: verifies the token hash, signs in
│   │   ├── dashboard/        # Signed-in area (layout runs requireAdmin)
│   │   │   ├── layout.tsx    # Sidebar (with counts), header, ⌘K menu, shortcuts (nav filtered by role)
│   │   │   ├── page.tsx      # → /dashboard/overview
│   │   │   ├── overview/     # Overview: drafts, scheduled, new leads, recent changes, search health
│   │   │   ├── publishing/   # Queue (drafts, scheduled) and History (restore)
│   │   │   ├── settings/     # Site settings editor + contrast check
│   │   │   ├── navigation/   # Header / mega-menu builder
│   │   │   ├── footer/       # Footer editor
│   │   │   ├── media/        # Media library (paged and searched in SQL)
│   │   │   ├── pages/        # Pages list + page builder ([id])
│   │   │   ├── content/      # Collections: [collection] list, new, [id]
│   │   │   ├── users/        # Users & roles (owner only)
│   │   │   └── account/      # Set or change your password
│   │   ├── login/            # Email + password sign-in
│   │   ├── logout/route.ts   # Clears the session cookie
│   │   ├── layout.tsx        # Root: themes, toploader, nuqs, providers
│   │   ├── not-found.tsx
│   │   └── page.tsx          # → /dashboard
│   ├── components/
│   │   ├── ui/               # shadcn/ui components (vendored)
│   │   ├── app/              # Shared parts: PageHeader, StatusBadge, EmptyState, ConfirmDialog, IconTile, ListSearch, breadcrumb title, shortcuts
│   │   ├── entity-table/     # EntityTable: the list for pages, catalogue kinds and collections
│   │   ├── forms/fields/     # Field components for useAppForm
│   │   ├── command-menu/     # ⌘K command menu
│   │   ├── layout/           # Sidebar, header, page container, providers
│   │   ├── themes/           # next-themes provider, fonts
│   │   └── icons.tsx         # The only icon import point
│   ├── config/nav-config.ts  # Sidebar and ⌘K items
│   ├── features/
│   │   ├── auth/             # Sign-in server action, schema, form
│   │   ├── editor/           # Editor header, layout, status, picker, schedule dialog, undo/redo, unsaved guard
│   │   ├── lists/            # List options and the list query (search, status, sort, paging)
│   │   ├── search/           # ⌘K record search
│   │   ├── overview/         # Overview helpers
│   │   ├── publishing/       # EDITABLE registry, actions, EntityEditor, live preview session and doc
│   │   ├── preview/          # The device preview tab: channel, frames, devices
│   │   ├── pages/            # Page builder, section cards, block meta, SERP preview, create page
│   │   ├── collections/      # Reference picker + options
│   │   ├── settings/         # Settings fields, contrast check
│   │   ├── media/            # Upload (signed URL), library, picker field
│   │   ├── users/            # Invite, roles, password
│   │   └── account/          # Password form
│   ├── hooks/
│   ├── lib/
│   │   ├── auth.ts           # requireAdmin() / requireOwner() (server-only)
│   │   ├── publishing.ts     # loadEditable(): live value or open draft
│   │   ├── action-result.ts  # ActionResult, runAction, readable RPC errors
│   │   ├── contrast.ts       # WCAG contrast ratios
│   │   ├── supabase/service.ts # service role, ONLY for sending invitations
│   │   ├── supabase/server.ts# createClient() for the signed-in user
│   │   ├── safe-path.ts      # Same-origin redirect check
│   │   ├── site-settings.ts  # getSiteName() / adminTitle() (cached, server-only)
│   │   ├── form.ts           # useAppForm
│   │   └── query-client.ts   # TanStack Query client
│   ├── proxy.ts              # Session refresh + signed-out redirect
│   ├── styles/               # globals.css, theme.css, admin-theme.css
│   └── types/
├── .oxlintrc.json            # Extends the root config with the starter's rules
├── next.config.ts
├── playwright.config.ts
└── vitest.config.ts
```

## Commands

Run them from the repo root with turbo (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`), or in this folder:

```bash
pnpm dev          # next dev on http://localhost:3100
pnpm lint         # oxlint
pnpm typecheck    # tsc --noEmit
pnpm test         # vitest run
pnpm test:e2e     # playwright test (needs the local Supabase stack and seed)
```

The local database is managed from the root: `pnpm db:start`, `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` (see `packages/db`).

## Environment

`apps/admin/.env.local`, copied from the root `.env.example`:

| Variable                                                                       | Purpose                                                                                                                                         |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                                                     | Supabase API URL (local: `http://127.0.0.1:54721`)                                                                                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                | Publishable / anon key from `pnpm db:status`                                                                                                    |
| `NEXT_PUBLIC_SITE_URL`                                                         | Public site origin: the device preview frames, preview links and revalidate calls                                                               |
| `LIVE_PREVIEW_SECRET`                                                          | Signs live-preview sessions. The site reads the same value. At least 32 characters                                                              |
| `REVALIDATE_SECRET`                                                            | Shared secret for the public site's `/api/revalidate`                                                                                           |
| `LEAD_NOTIFY_SECRET`                                                           | Shared with the database's lead hook (`db:secrets` stores it in Vault). At least 32 characters                                                  |
| `ADMIN_URL`                                                                    | The admin's own origin (links in lead emails; `db:secrets` builds `lead_notify_url` from it)                                                    |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Mail for new-lead emails. Locally: `127.0.0.1`, `54725`, the stack's mail catcher (web UI on 54724)                                             |
| `SUPABASE_SERVICE_ROLE_KEY`                                                    | Server only. Used for invitations (after `requireOwner()`) and in `/api/hooks/lead` (after the secret check). Local value from `pnpm db:status` |

`@ephoenix/db/env` validates the two Supabase variables and throws a clear error when either is missing.

## Authentication and authorization

- **`src/proxy.ts`** runs on every request.
  - It refreshes the Supabase session cookie (`auth.getClaims()`).
  - It sends signed-out visitors to `/login?next=…`. Only `/login` and `/logout` are public.
  - It sends a signed-in visitor who opens `/login` to `/dashboard`.
- **`requireAdmin()`** (`src/lib/auth.ts`, server-only, cached per request) is the gate for every page and server action.
  - It checks `auth.getUser()` and the user's own `public.admins` row, readable under RLS.
  - It returns `{ supabase, user, role }`.
  - No user → `/logout`. A user without an admins row → `/logout?error=not-admin`, which shows a notice on `/login`.
  - A lookup that keeps failing throws instead of signing out. That avoids a `/login` ↔ `/dashboard` redirect loop on transient errors.
- **Sign-in** is the server action `signIn` in `src/features/auth/actions.ts`. It returns one generic message for every failure, so the form never reveals which emails exist. `next` is cleaned with `safeRedirectPath()` to prevent open redirects.
- **Sign-out** is `src/app/logout/route.ts`. It is a route handler, so it can clear the cookie. Link to it with a plain `<a href='/logout'>`, never `<Link>`, because prefetching would sign the user out.
- **Every new page** under `/dashboard` calls `await requireAdmin()` itself, not only the layout. **Every server action** calls it first.
- **`requireOwner()`** adds the owner role check and 404s for editors (Users & roles). Nav items carry `roles` (`src/config/nav-config.ts`), and the page checks again.
- **Invitations:** the owner's invite (service role, `inviteUserByEmail`) sends an email that links to `/auth/confirm?token_hash=…&type=invite`. The token is verified on the server and the user lands on `/dashboard/account` to choose a password. An email that already has an account just gets the role (`set_admin_role_by_email`).
- **The database is the final authority.** Live tables have no write grants. Every write is a `security definer` RPC that checks `is_admin()` or `is_owner()` (in `packages/db/supabase/migrations`). The service-role key is used for invitations only.

## Conventions

- **Supabase:**
  - Server code uses `createClient()` from `@/lib/supabase/server` (or `requireAdmin().supabase`).
  - Client components use `createBrowserClient()` from `@ephoenix/db/browser`.
  - Shared queries live in `@ephoenix/db/queries`.
  - Types come from `@ephoenix/db` (`Database`, `Tables<'…'>`). Regenerate them with `pnpm db:types` after a migration.
- **React Query** for client data:
  - Prefetch with `void queryClient.query(...).catch(noop)` on the server, then `useSuspenseQuery` on the client.
  - Wrap in `HydrationBoundary` + `dehydrate`, with `<Suspense fallback>` for streaming.
  - Use `useMutation` for writes.
- **Server actions** return `ActionResult` through `runAction()` (`@/lib/action-result`). RPC errors with our codes (P0422, P0409, P0404) show their message; anything else shows a generic one.
- **Lists** page, filter and count in SQL (`range`, `ilike` with `likePattern()`, `count: 'exact'`), with their state in the URL. No polling anywhere.
  - Pages, catalogue kinds and collections use `EntityTable` (`src/components/entity-table/`), fed by `loadEntityList()` (`src/features/lists/query.ts`): search as you type, a Status filter, sortable columns, row menus (Open, View on site, Publish now, Discard draft…, Delete…) and bulk Publish and Delete. Drafts never published are found too.
  - Destructive actions ask first through `ConfirmDialog` (`@/components/app/confirm-dialog`). Status words come from `statusOf()` (`@/lib/status`) and show as `StatusBadge`.
  - Empty lists use `EmptyState`, which tells "No results" from "Nothing yet".
- **Feature folders:** `src/features/<feature>/` holds `components/`, `schemas/`, server `actions.ts` and an `api/` layer (`types.ts` → `service.ts` → `queries.ts` with query-key factories).
- **nuqs** for URL search params: the server parses `searchParams` (`parseListParams()` for lists), the client uses `useQueryStates` with `shallow: false` so the server list reloads.
- **Forms:**
  - Use `useAppForm` from `@/lib/form` and `form.AppField`, rendering the field components (`field.TextField`, `field.SelectField`, …).
  - Use form-level Zod `onSubmit` validators.
  - Drop to the raw `form.Field` for one-off custom fields.
- **Brand values:** never write the site name, product name or brand copy as literals. They come from `site_settings`:
  - Server components use `getSiteName()` (React `cache()`, anon client) and `adminTitle()` from `@/lib/site-settings`. The root `generateMetadata` builds the title as `<name> Admin`.
  - Client components (the sidebar) receive the values as props from a server layout.
  - If the read fails, show neutral copy ("Admin", "the website"), never a hardcoded brand.
- **Page headers:** use `PageContainer` props (`pageTitle`, `pageDescription`, `pageHeaderAction`, `pageTabs`, `width`); it renders `PageHeader` (an `<h1>`). Editors render `EditorHeader` instead.
- **Navigation:** add sidebar and ⌘K items in `src/config/nav-config.ts`. Optional `shortcut: ['x', 'y']`.
- **Icons:** import only from `@/components/icons`. To add one, import it from `@tabler/icons-react` in `icons.tsx` and add it to `Icons`.
- **Theme:** one, in `src/styles/admin-theme.css`, light and dark. Its accent follows the site's brand colour (see Technology stack); there is no theme picker. Fonts are in `src/components/themes/font.config.ts`.
- **Formatting:** single quotes, JSX single quotes, semicolons, no trailing commas, 2-space indent, 100 columns. Run `pnpm format` at the root.
- **Imports:** type-only imports use `import type` / `type X` (`verbatimModuleSyntax`).

## Testing

- **Vitest** (`src/**/*.test.ts`): unit tests with mocked Next and Supabase modules. See `src/lib/auth.test.ts` (requireAdmin) and `src/lib/safe-path.test.ts`.
- **Playwright** (`e2e/`): the flows against `http://localhost:3100`, using the seeded users:
  - `admin@local.test` / `admin12345` (owner)
  - `nonadmin@local.test` / `nonadmin12345` (signed in, not an admin)

  `webServer` reuses a running dev server, or starts `pnpm dev`. Run `npx playwright install chromium` once.
  - The seed holds users and settings only, so a spec creates the content it needs (a category, a page) and removes it after.
  - Use the helpers in `e2e/helpers.ts` for the editor:
    - `editor.save`, `editor.publish`, `editor.menu(page, 'Schedule…')`, `editor.delete` and `editor.status`;
    - `addComponent(page, 'Pull quote')` and `pickRef(page, trigger, label)`;
    - `openEditor` / `editorReady`: wait for hydration before typing;
    - `editor.remountAfter`: wait out the remount after a first publish or a restore.

## Adding a feature (end to end)

1. Migration in `packages/db/supabase/migrations`, with RLS and grants, plus pgTAP tests in `packages/db/supabase/tests`. Then run `pnpm db:reset && pnpm db:types && pnpm db:test`.
2. Shared queries in `packages/db/src/queries.ts`, if the public site reads them too.
3. `src/features/<feature>/`: schema, server actions (each starting with `requireAdmin()`), components.
4. A route under `src/app/dashboard/<feature>/` that calls `requireAdmin()` and renders inside `PageContainer`.
5. A nav item in `src/config/nav-config.ts`.
6. Vitest for the logic and a Playwright spec for the flow.
