# Mahesh Architects admin: feature inventory and how it works

Source (read only): `<mahesh-source>/`.
Every path below is relative to that folder:

- `admin/` is the CMS (primary source).
- `mahesh-consultant/` is the public site that reads the CMS content.
- `admin-heni/` is an **older** git worktree of `admin` (its `.git` points to `admin/.git/worktrees/admin-heni`). See section 9.

---

## 0. Key findings in brief

1. **One admin runs five websites** from one shared Supabase project: `mahesh`, `sthapati`, `interior512`, `kanzariya`, `atrangi`. Every content row has a `site_id` column. The admin and the sites talk only through the database, plus one HTTP call (`POST /api/revalidate`) that clears a site's cache.
2. **Draft, preview and publish happen in Postgres.** Saving writes a row to `publish_queue`, and the live tables are not touched. Publishing runs `apply_publish()`, which copies the payload into the live table. Scheduled publishes run from `pg_cron` every minute. Preview uses a short-lived hashed token and the RPC `get_preview_drafts()`. The site lays those drafts over its live rows in Next.js draft mode.
3. **Forms are described as data, not written by hand.** One `FieldDef[]` list drives the form UI, the Zod validation (in the browser and again on the server) and the mapping between form values and database rows. There are about 90 forms, and all of them render through one `EntityForm`.
4. **What the editor can change:** site settings (identity, contact, socials, SEO, announcement bar), fixed page sections ("content blocks": headings, intros, lists, images and CTAs for each page) and collections (projects, posts, services, team, stats, FAQs, offices, media, categories, tags, products).
5. **What the editor CANNOT change in Mahesh.** "Control every element" goes beyond what Mahesh does:
   - Header and drawer navigation, and the footer link columns, are hard-coded arrays in the site (`mahesh-consultant/src/components/layout/NavDrawer.tsx:17-31`, `Footer.tsx:15-26`).
   - Colours, fonts and design tokens live only in site CSS (`mahesh-consultant/src/styles/globals.css`). The admin's "themes" style the admin UI only, not the site.
   - Section order and visibility for each page are fixed in the site's page components. There is no block or page builder, and no way to add a new page.
   - Site configuration (domain, enabled modules, preview and revalidate URLs) can only be changed with SQL.

   For ePhoenix to give the user control of every element, these need **new** modules beyond a 1:1 copy. Section 10 lists them.
6. **Preview opens a new tab, not an iframe, and does not update live.** To see a new edit, the editor has to save the draft again and reload the preview tab. The preview shows **every** open draft for that site, not only the item being edited.

---

## 1. Architecture

### 1.1 Stack

| Layer | Admin (`admin/package.json`) | Public site (`mahesh-consultant/package.json`) |
|---|---|---|
| Framework | Next.js 16.2 App Router, React 19.2, TS 5.7 | Next.js 16.2, React 19.2 |
| UI | shadcn/ui on Base UI (`@base-ui/react`), Tailwind v4, tabler icons via `@/components/icons` | Tailwind v4, gsap, lenis, motion, lucide |
| Forms | TanStack Form (`createFormHook`) + Zod 4 | Zod (contact form) |
| Data | `@supabase/ssr` + `supabase-js`, TanStack Query (installed; content screens are mostly RSC + server actions) | `supabase-js` with Next fetch-cache tags |
| Rich text | Lexical 0.49 (`@lexical/rich-text`, `list`, `link`) | Own renderer for Lexical JSON (`src/lib/lexical/renderNodes.tsx`) |
| Tables / URL state | TanStack Table, nuqs | n/a |
| Search | kbar (⌘K) + `search_content` RPC | n/a |
| Media | Cloudinary (signed direct upload from the browser) | Cloudinary `next/image` loader |
| Email | nodemailer over Gmail SMTP | none (sites hold no email credentials) |
| Tooling | oxlint, oxfmt, husky, vitest, SQL tests in `supabase/tests` | eslint, vitest |
| Hosting | Vercel (cron in `admin/vercel.json`), Dockerfiles | Vercel, static/ISR |

The admin started from the MIT `next-shadcn-dashboard-starter` (`admin/LICENSE`, `admin/AGENTS.md` is mostly the starter's text). The project's own conventions are in `admin/CLAUDE.md` and `admin/README.md`.

### 1.2 Admin folder structure (`admin/src`)

```
app/
  login/page.tsx, logout/route.ts, page.tsx (→ /dashboard)
  dashboard/layout.tsx            auth gate + sidebar + kbar
  dashboard/page.tsx              per-site cards with draft/scheduled/failed counts
  dashboard/publishing/page.tsx   queue: Drafts / Scheduled / Needs attention / History
  dashboard/enquiries/(page|[id])
  dashboard/[site]/page.tsx       → redirects to settings
  dashboard/[site]/settings/page.tsx
  dashboard/[site]/content/page.tsx, content/[key]/page.tsx   content blocks
  dashboard/[site]/[collection]/(page|new|[id])               every collection
  dashboard/[site]/subscribers/page.tsx
  api/hooks/enquiry/route.ts      DB webhook → emails
  api/cron/media-cleanup/route.ts Vercel cron → Cloudinary delete
blocks/<site>.ts, index.ts, helpers.ts   content-block registry per site
config/collections.ts   collection definitions (fields, preview paths, ordering)
config/settings.ts      settings fields
config/site-capabilities.ts  which modules/post types/stat groups/media placements each site renders
config/enabled-sites.ts NEXT_PUBLIC_ENABLED_SITES filter
config/nav-config.ts    sidebar built from sites.modules
features/{auth,collections,content,enquiries,media,publishing}/
lib/fields.ts           the field-descriptor engine
lib/publish/{validate,editable,revalidate,tags,copy-project}.ts
lib/supabase/{server,client,service,types}.ts
lib/lexical/*           schema, normalize-on-paste, nodes, theme
proxy.ts                Next 16 "proxy" (middleware): session refresh + redirect to /login
supabase/migrations, seed.sql, tests/
scripts/sync-block-defaults.mjs
```

### 1.3 How the admin and the sites are connected

- **One Supabase project is shared** by the admin and all five sites. Sites read with the **publishable (anon) key**. RLS lets them see only rows with `is_published = true` (`admin/supabase/migrations/20261001100100_content.sql`, the policy loop at the bottom). No site holds a service key.
- **Admin to site:** after a publish, the admin calls `POST {sites.revalidate_url}` with the header `x-revalidate-secret` and the body `{tags:[…]}` (`admin/src/lib/publish/revalidate.ts`). The site runs `revalidateTag(tag, {expire:0})` for each tag (`mahesh-consultant/src/app/api/revalidate/route.ts`). Tags are checked against `/^[a-z_]{1,40}$/`, with at most 30.
- **Mapping from entity to cache tag:** `admin/src/lib/publish/tags.ts` (`ENTITY_TAGS`). For example, `projects→['projects']`, `project_categories→['categories','projects']` and `content_blocks→['blocks']`. Every site read is also tagged `all`.
- **Site caching:** `mahesh-consultant/src/lib/supabase/db.ts`. `db(...tags)` returns a Supabase client whose fetch uses `cache:'force-cache', next:{tags:[...tags,'all']}`. There is **no time-based revalidation**: pages stay cached until a publish clears their tag. In draft mode the client switches to `cache:'no-store'`.
- **Backup revalidation from the database:** `_revalidate_pending()` (called every minute by `publish_due()`) uses `pg_net` to POST to each site for queue rows that still have `revalidate_status='pending'`. It waits 2 minutes before taking over from an admin-initiated publish and retries up to 3 times. The secret is read from Vault (`revalidate_secret`). Files: `20261001100300_publishing.sql`, fixed in `20261025100000_qa_fixes.sql` §1.
- **Site to admin (enquiries):** the site calls the RPC `submit_enquiry()` from the browser. An `AFTER INSERT` trigger `notify_enquiry()` then uses `pg_net` to POST `{id}` to the admin's `/api/hooks/enquiry`, using `x-hook-secret` from Vault. The admin sends the emails. Files: `20261002090000_enquiry_notify.sql`, `admin/src/app/api/hooks/enquiry/route.ts`.
- **Default copy:** each site keeps its built-in text in `src/content/defaults.ts` (`BLOCK_DEFAULTS`). `admin/scripts/sync-block-defaults.mjs` copies it into `public.block_defaults` with the service key, so an editor that has never been used opens pre-filled with the text the site shows today. `admin/src/blocks/drift.test.ts` loads every site's source and fails if a block key exists on one side only.

### 1.4 Auth and login flow

1. `admin/src/proxy.ts` runs on every request. It refreshes the Supabase session cookie (`getClaims()`) and sends signed-out visitors to `/login?next=…`. The public paths are `/login`, `/logout`, `/api/hooks`, `/api/cron`, and those last two check their own shared secrets. A signed-in user who opens `/login` is sent to `/dashboard`.
2. `/login` (`app/login/page.tsx` with `features/auth/components/login-form.tsx`) uses email and password through `signInWithPassword` (`features/auth/actions.ts`). The Zod schema is in `features/auth/schema.ts`. Every failure shows the same message, so the form never reveals which emails exist. `next` is cleaned with `safeRedirectPath()` (`lib/safe-path.ts`), so it cannot be used as an open redirect.
3. `requireAdmin()` (`admin/src/lib/auth.ts`) is cached per request and called by the dashboard layout, every page and every server action. It needs `auth.getUser()` and the RPC `is_admin()` to return true. A signed-in user who is not an admin goes to `/logout?error=not-admin`. A transient RPC error is retried once and then thrown; the user is not signed out, which avoids a redirect loop.
4. `/logout` (`app/logout/route.ts`) is a route handler, so it can actually clear the cookie (`signOut({scope:'local'})`).
5. There is no sign-up, password reset or MFA in the UI. Admin accounts are created in Supabase Auth and added to `public.admins`. The local seed creates two admins (`admin/supabase/seed.sql`).

---

## 2. Every admin module and page (the 1:1 checklist)

### 2.0 Shared behaviour on every edit screen

Implemented in `admin/src/features/publishing/components/entity-form.tsx`, `publish-bar.tsx` and `use-publisher.ts`.

- **Sticky publish bar** with these controls:
  - Status badge: `Live`, `Hidden`, `New`, `Draft · not live`, `Unpublished changes` or `Scheduled · <date>`.
  - **Discard changes** (shown only when a draft exists).
  - **Save draft**.
  - **Preview** (shown only when the screen has a `previewPath`).
  - **Publish later** (a popover with a `datetime-local` input, defaulting to now + 1 h; the server requires at least now + 30 s).
  - **Publish now**.
- **What the form shows:** the live row with the open draft laid over it (`lib/publish/editable.ts → getEditable`). The form remounts when the draft changes (`key={draft.queueId ?? 'live'}`).
- **Validation:** Zod `onSubmit` in the browser (`schemaFor(fields, site)`), then the same rules again on the server in `validateDraft` (`lib/publish/validate.ts`). The server rebuilds the payload from the field definitions, so any undeclared key is dropped. On an invalid submit, a toast names the field, and the page scrolls to and focuses that field (`data-field` attribute). Rich-text errors get a dedicated "paste as plain text" hint.
- **Unsaved-changes guard:** the browser's `beforeunload` prompt, plus a dialog when an in-app `<a>` is clicked (`hooks/use-unsaved-changes.tsx`).
- **"Visible on the website" toggle** (`is_published`) on every collection item: hide without deleting.
- **Slug:** optional. If empty it is generated from the title, and a typed slug is cleaned (`config/collections.ts → slugify/withSlug`).
- **Fields hidden for each site** (`sites` / `hideOn` on a field): a hidden field keeps its saved value and is not validated (`lib/fields.ts → fieldOnSite`).
- **Delete:** goes through the queue as `action='delete'` and **publishes immediately** (`features/publishing/actions.ts → deleteEntity`). An item that was never published only has its draft cancelled. Before deleting a category, a confirm dialog says how many items use it, counted from the browser (`collection-list.tsx → loadUsage`). Deleting a product category is blocked while products still use it (the foreign key has no cascade).
- **Reorder:** ↑/↓ arrow buttons on the list (no drag and drop). The full order of ids is saved as `action='reorder'` and **published immediately** (`actions.ts → reorder`). It is disabled while a group tab is selected.
- **List screens:** server-side pagination (`?page=&perPage=`, `lib/pagination.ts`). Brand-new draft-only rows are mixed into the list. Each row has a thumbnail and `Draft`/`Scheduled`/`Hidden`/pending-delete badges. Optional group tabs by one field (`groupBy`). Implemented in `app/dashboard/[site]/[collection]/page.tsx` and `features/collections/components/collection-list.tsx`.

### 2.1 Field types (the field engine: `admin/src/lib/fields.ts`, `components/forms/fields-renderer.tsx`, `components/forms/fields/*`)

| Type | UI | Stored as | Validation |
|---|---|---|---|
| `text` (+ `format: email/phone`) | input | text | trimmed; required; email via Zod; phone `^\+?[0-9 ()-]{6,20}$` |
| `textarea` | textarea | text | required → min 1 |
| `url` | url input | text | http(s) only |
| `number` (`min`,`max`,`integer`) | number input | numeric | ranges, int |
| `select` | select (options can be filled at runtime) | text / uuid | required |
| `checkboxes` | checkbox group | `string[]` (for example `tag_ids`) | |
| `toggle` | switch | boolean | |
| `date` | date input | date / timestamptz (sliced to YYYY-MM-DD) | |
| `tags` | tag input | `text[]` | |
| `richtext` | Lexical editor | jsonb (Lexical state) | node whitelist (`lib/lexical/schema.ts`) |
| `image` (`folder`, `video`, `columns`) | upload, paste URL, alt text, preview, remove | `{url,public_id,alt}` jsonb, **or** the columns `{name}_url/_public_id/_alt` | URL is http(s) or `/path`; alt is optional |
| `gallery` | ordered images with alt text, ↑/↓ | array of image objects (`project_images` rows for projects) | |
| `list` | repeater: add, remove, ↑/↓, "Item n" | jsonb array | nested schema |
| `group` | fieldset | nested jsonb object (for example `details`, `meta`) | nested schema |

**Rich text toolbar** (`components/lexical/Toolbar.tsx`): bold, italic, underline, strikethrough, H2, H3, quote, bulleted list, numbered list, link, alignment. Allowed nodes: root, paragraph, heading, quote, list, listitem, link, text, linebreak. Link URLs must be http(s), mailto, tel or a same-site `/path`. `NormalizePlugin.tsx` with `lib/lexical/normalize.ts` rewrites pasted content the site cannot render (for example a pasted H1). There is no image node in the editor; Kanzariya works around this with `posts.details.section_images`.

### 2.2 Global pages

| Page | File | Features |
|---|---|---|
| Login | `app/login/page.tsx` | email + password, `next` redirect, "not-admin" notice |
| Dashboard | `app/dashboard/page.tsx` | a card per enabled site: domain, and counts of drafts, scheduled and failed items, or "Everything published"; links to the site's Settings |
| Publishing | `app/dashboard/publishing/page.tsx` + `features/publishing/components/queue-actions.tsx` | tabs **Drafts** (by date saved), **Scheduled** (by go-live date), **Needs attention** (failed publish or failed site refresh), **History** (published and cancelled, newest first, limit 200). Columns: change label, entity and action, site, date, status badges (`scheduled`, `site not refreshed`, `refreshing…`), error text. Row actions: Publish now, Unschedule, Retry, Discard. **"Publish all <site> drafts (n)"** per site. No rollback or restore. |
| Enquiries list | `app/dashboard/enquiries/page.tsx` | filters `open` (new + read, the default), `new`, `read`, `responded`, `archived`, `all`; filter by site; paged in the database |
| Enquiry detail | `app/dashboard/enquiries/[id]/page.tsx` | name, email, phone, topic, message, site, date; **status select** (`features/enquiries/components/status-select.tsx` → `setEnquiryStatus`); **Reply** (a `mailto:` link with `Re: <topic>`); **Delete** with confirm (`delete-enquiry.tsx`, which deletes from the browser client under RLS) |
| ⌘K search | `components/kbar/*`, `content-search.tsx` | navigation actions plus a database search (`search_content` RPC, 250 ms debounce, 2–100 characters, 20 hits) across projects, posts, services, team, project categories, FAQs, products and product categories; searches all sites outside a site page |
| Sidebar / site switcher | `components/layout/app-sidebar.tsx`, `site-switcher.tsx`, `config/nav-config.ts` | an Overview group (Dashboard `d d`, Publishing `p p`, Enquiries `e e`) and a group for each site built from `sites.modules`; remembers the last site in a cookie |
| Admin UI themes | `components/themes/*`, `styles/themes/*.css` | 10 colour themes plus light/dark for the **admin UI** (not the site) |

### 2.3 Per-site modules (`/dashboard/[site]/…`)

Which modules a site gets comes from `sites.modules` (database) and `SUPPORTED_MODULES` (`config/site-capabilities.ts`). Mahesh has: settings, content, projects, posts, services, stats, team.

#### Settings: `app/dashboard/[site]/settings/page.tsx`, fields in `config/settings.ts`, table `site_settings` (one row per site)

| Field | Type | Notes |
|---|---|---|
| name | text, required | Site name |
| tagline | text | |
| description | textarea | |
| email | text/email | |
| phone | text/phone | |
| whatsapp | url | `https://wa.me/…` |
| hours | text | |
| address | textarea | |
| socials | list of {platform (text), username (text), url (url, required)} | the site picks out instagram, linkedin, facebook, x/twitter by platform name (`mahesh-consultant/src/lib/data/settings.ts`) |
| announcement | text | "Leave empty to hide it" (shown by `AnnouncementBar`) |
| seo_title, seo_description | text | site-wide defaults for `<title>` and description (`mahesh-consultant/src/app/layout.tsx → generateMetadata`) |
| og_image | image (columns) | social share image; Mahesh only |

Preview path: `/`. Uses the same draft and publish flow as everything else.

#### Page content (content blocks): `app/dashboard/[site]/content/page.tsx`, `content/[key]/page.tsx`, `features/content/components/editors.tsx`, registry `admin/src/blocks/*.ts`

- The index groups blocks by page (one card per page). Each block shows a badge: `Live`, `Unpublished changes`, `Scheduled` or `Using site default` (`lib/blocks.ts → getBlockStates`).
- The editor prefills from the saved block, otherwise from `block_defaults`, otherwise empty, and shows a notice saying which.
- Stored in `content_blocks(site_id, key 'page.section', data jsonb)`, with the payload `{key, data}`.
- The **full Mahesh block list** (`admin/src/blocks/mahesh.ts`). "intro" means `eyebrow` (text), `title` (text, required) and `body` (textarea):

| Key | Page | Label | Extra fields | Preview |
|---|---|---|---|---|
| `home.hero` | Home | Hero | `badge` text; `captions` list {number, title, description} (4 corners) | `/` |
| `home.firms` | Home | Our expertise (firms) | intro + `firms` list {name, role, logo image} | `/` |
| `home.projects` | Home | Projects teaser | intro (shows the first 3 projects) | `/` |
| `home.research` | Home | Research teaser | intro + `image` | `/` |
| `home.contact` | Home | Contact section (also `/contact`) | intro | `/` |
| `about.header` | About | Header | intro (figures come from Stats "about") | `/about` |
| `about.approach` | About | Our approach | intro + `image` | `/about` |
| `about.regions` | About | Where we work | intro + `items` list {title} | `/about` |
| `about.group` | About | The group | intro | `/about` |
| `about.principles` | About | How we work / culture | `items` list of intro cards | `/about` |
| `about.ctas` | About | Closing headings | `careers` text, `explore` text | `/about` |
| `services.intro` | Services | Header (also on the home page) | intro | `/services` |
| `services.cta` | Services | Closing heading | `title` | `/services` |
| `services.process` | Services | How we work (steps) | intro + `items` {title, body} | `/services` |
| `services.why` | Services | Why Mahesh Consultant | intro + `items` {title, body} | `/services` |
| `careers.header` | Careers | Header + values | intro + `values` {title, body} | `/careers` |
| `careers.cta` | Careers | Closing CTA | `title`, `body` | `/careers` |
| `projects.intro` | Projects | Page header | intro | `/projects` |
| `blog.intro` / `news.intro` / `awards.intro` / `research.intro` | listing pages | Page header | intro + `empty` (text shown when the list is empty) | page |
| `team.intro` | Team | Page header | intro | `/team` |
| `research.focus` | Research | Focus areas | intro + `items` | `/research` |
| `contact.next` | Contact | What happens next | intro + `items` | `/contact` |
| `global.cta` | Global | Closing CTA on listing pages | intro | `/projects` |
| `global.footer` | Global | Footer | `name` text, `tagline` textarea | `/` |

Reusable block shapes are in `admin/src/blocks/helpers.ts` (`ctaBlock`, `headingBody`, `titledItems`, `image`). The other sites register 11–27 blocks each in `blocks/{sthapati,interior512,kanzariya,atrangi}.ts`.

#### Collections: generic list and edit screens, defined in `admin/src/config/collections.ts`

All of them use `app/dashboard/[site]/[collection]/{page,new/page,[id]/page}.tsx`, `lib/collections.ts` (select options filled at runtime) and `features/collections/components/collection-editor.tsx`. Every collection also has `is_published` ("Visible on the website").

| Collection (URL key → table) | Orderable | Group tabs | Preview path | Fields (type) |
|---|---|---|---|---|
| **projects** → `projects` (+ `project_images`) | yes | | `/projects/{slug}` | title (text, req), slug, category_id (select from project_categories), is_featured (toggle, hidden on every site), description (textarea), brief (textarea), content (richtext), cover_image (image cols), images (gallery), client, location, year (int 1900–2100), status, area, discipline, scope (textarea), spaces (tags), details group (Kanzariya only: role, team, timeline, start_date, highlights[], materials[], features[{title, items[]}], challenges[{problem, solution}]), seo_title, seo_description |
| **project-categories** → `project_categories` | yes | | `/projects` | name (req), slug, summary, description, capabilities (tags), image |
| **posts** → `posts` (+ `post_tag_links`) | no (ordered by date) | by `type` | `/{type}/{slug}` | type (select from the site's post_types, req), published_at (date shown, req, defaults to today), title (req), slug, excerpt, featured_image, content (richtext), category_id (select), read_time, author, author_source (press source), tag_ids (checkboxes), details.section_images (Kanzariya), seo_title, seo_description |
| **post-categories** → `post_categories` | yes | by `post_type` | n/a | name, slug, post_type (select). On Mahesh, a News category with slug `awards` fills `/awards`. |
| **post-tags** → `post_tags` | no | by `post_type` | n/a | name, slug, post_type |
| **services** → `services` | yes | | `/services` | title (req), slug, category, description, capabilities (tags), image, icon (image) |
| **process** → `process_steps` | yes | | `/` | title (req), phase, description, details group (Kanzariya: company, location, start/end date, responsibilities[], skills[], key_learnings[], impact[], gallery) |
| **stats** → `stats` | yes | by `stat_group` | `/` | stat_group (select from `STAT_GROUPS`; for Mahesh `hero` = Home hero, `about` = About page), value (text, e.g. "12+", req), label (req), note, count (int, for count-up), prefix, suffix, icon (name). The list flags any stat in a group the site does not show. |
| **team** → `team_members` | yes | | `/team` | name (req), role, discipline, is_lead (Leadership toggle), bio, photo |
| **faqs** → `faqs` | yes | | `/contact` | question (req), answer (req) |
| **offices** → `offices` | yes | | `/contact` | city (req), is_primary, address_lines (tags), hours, phone, map_url |
| **media** → `media_items` | yes | by `placement` | `/` | placement (select from `MEDIA_PLACEMENTS`; the DB check allows only banner/gallery/reel/residences), category, media (image or video, req, stored as `url/public_id/alt`), kind (image/video), title, caption, meta group {subtitle, cta_text, cta_link, shape} |
| **products** / **product-categories** (Atrangi shop) | yes | | `/product/{slug}`, `/shop` | name, slug, artist, price (int ₹), category_id (req), collection/palette/orientation (fixed lists), medium, size, year, description, image (req), is_home_pick, is_statement (only one per site, enforced by a trigger) |

**Copy project to other websites** (`features/collections/components/copy-project-dialog.tsx`, `features/collections/actions.ts → copyProjectToSites`, `lib/publish/copy-project.ts`): copies a project to 1–4 other sites, each as an independent **draft**. It gives each copy a unique slug on the target site and matches the category by slug or name. The result is reported per site.

#### Subscribers: `app/dashboard/[site]/subscribers/page.tsx`
A read-only list of email and sign-up date. No pagination and no export (the code has a "ponytail" note about CSV export).

### 2.4 Media upload (`admin/src/features/media/actions.ts`, `upload.ts`, `components/forms/fields/image-field.tsx`)

- The browser uploads **directly to Cloudinary**. The server action `signUpload(siteId, subfolder, kind)` signs `allowed_formats`, `folder` and `timestamp` with SHA-1. The folder is `{sites.cloudinary_folder}/{field.folder}`. The API secret stays on the server.
- Allowed formats: images `jpg, jpeg, png, webp, avif`, videos `mp4, webm`. Size limits are checked in the browser: 15 MB for images, 100 MB for videos.
- The field also accepts a pasted `https://` URL, which is stored with `public_id: null`. Thumbnails use Cloudinary transforms (`thumb()`). Relative `/media/x.jpg` paths are shown from the site's origin (`SiteContext`).
- **Cleanup of unused images:** when a publish stops using a `public_id` and nothing else references it, `_apply_item` writes it to `media_trash`. A daily Vercel cron (`admin/vercel.json`, 21:30 UTC) at `api/cron/media-cleanup/route.ts` calls `media_trash_due(now-7d, 100)` and bulk-deletes those assets from Cloudinary. The call is authorised with `Bearer $CRON_SECRET`.
- There is **no media library** to browse earlier uploads. Each field uploads its own files.

---

## 3. How "control every element" is modelled

| Element | Mahesh model | Edited in |
|---|---|---|
| Site identity, contact, socials, SEO defaults, announcement bar | one `site_settings` row (flat columns + `socials` jsonb) | Settings |
| Section text and images on each page | `content_blocks` rows keyed `page.section`, `data` jsonb; the form for each key is a `FieldDef[]` in `blocks/<site>.ts`; the site reads it with `getBlock(key)` and merges it over `BLOCK_DEFAULTS` field by field (`mahesh-consultant/src/lib/blocks.ts`), so an empty field falls back to the default | Page content |
| Repeating content | a table per collection with `display_order` and `is_published` | Collections |
| Stats and media placed in specific sections | `stats.stat_group` / `media_items.placement`; the allowed values for each site are in `config/site-capabilities.ts` | Stats / Media |
| Footer | `global.footer` block (name, tagline) + Settings (contact, socials). **The link columns are hard-coded** (`mahesh-consultant/src/components/layout/Footer.tsx:15-26`). | partly |
| Header / navigation | **Hard-coded** (`NavDrawer.tsx:17-31`); only the social icons come from Settings | not editable |
| Colours, fonts, spacing | **Hard-coded** CSS tokens (`mahesh-consultant/src/styles/globals.css`) | not editable |
| Section order and visibility, adding pages | **Fixed in page components** (`mahesh-consultant/src/app/(site)/**/page.tsx`) | not editable |
| Which modules and fields exist for each site | `sites.modules`, `SUPPORTED_MODULES`, `sites`/`hideOn` on fields | SQL / code only |

It is a **fixed-schema, per-section form CMS**. It is not a block or page builder.

---

## 4. Preview, end to end

**Files**
- Admin: `admin/src/features/publishing/use-publisher.ts` (the `preview` intent), `features/publishing/actions.ts → saveDraft, createPreviewLink`, `config/collections.ts → previewPath/fillPath`, `blocks/*.ts → previewPath`.
- Database: `preview_tokens`, `get_preview_drafts()` in `admin/supabase/migrations/20261001100300_publishing.sql`.
- Site: `mahesh-consultant/src/app/api/preview/route.ts`, `api/preview/exit/route.ts`, `src/lib/preview.ts → withDrafts`, `src/lib/supabase/db.ts → isPreview/db`, `src/components/PreviewBar.tsx`. Every data loader in `src/lib/data/*.ts` and `src/lib/blocks.ts` passes its live rows through `withDrafts(entity, rows)`.

**Flow**
1. The editor clicks **Preview**. The browser opens `about:blank` synchronously, before any `await`, so it is not blocked as a popup.
2. The form is validated and `saveDraft()` upserts the single open draft for that entity in `publish_queue` (unique index `publish_queue_open_key (entity, entity_id) where status in ('draft','scheduled')`). **Previewing always saves a draft.**
3. `createPreviewLink(siteId, path)`:
   - creates a random 24-byte hex token;
   - inserts `sha256(token)` into `preview_tokens` (the default expiry is 30 minutes);
   - returns `{sites.preview_url}/api/preview?token=…&path=/projects/<slug>`.

   The path is filled from the form values (`/projects/{slug}`, `/{type}/{slug}`) or comes from the block's `previewPath`.
4. The new tab goes to that URL. The site's `/api/preview`:
   - calls `get_preview_drafts(SITE_ID, token)`, which raises an error if the token hash does not match or has expired;
   - runs `draftMode().enable()`;
   - stores the raw token in an httpOnly cookie `admin_preview_token` (30 min);
   - redirects to the path after `safeRedirectPath`.
5. On each request in draft mode:
   - `db()` stops caching (`no-store`);
   - `withDrafts()` fetches every open draft for the site once per request (React `cache`);
   - it lays the drafts over the live rows, using the same rules as publishing: upsert replaces or appends, delete removes, and reorder re-sorts by `ids` order;
   - it then drops `is_published=false` rows and sorts by `display_order`.
6. A fixed bar at the bottom of the page says "Preview — showing unpublished changes" and links to **Exit preview** (`/api/preview/exit`). Exiting disables draft mode, deletes the cookie and redirects to `/`.
7. `publish_due()` deletes expired tokens once they are more than 1 day old.

**Limitations to fix when we rebuild**
- There is no side-by-side iframe and no live update. Each change needs Save draft (or Preview again) and a reload.
- The preview shows **all** open drafts of the site, including other people's work in progress and scheduled items. It is not scoped to the item being edited.
- The token travels in the query string, so it ends up in browser history and access logs.

---

## 5. Database (`admin/supabase/`)

### 5.1 Tables

| Table | Key columns | RLS |
|---|---|---|
| `sites` | `slug` PK (`^[a-z0-9]+$`), name, domain, revalidate_url, preview_url, cloudinary_folder, `modules text[]`, `post_types text[]`, display_order | admins can SELECT; **all writes revoked** for anon and authenticated (`20261101210000_lock_sites_config.sql`) |
| `admins` | `user_id` PK → auth.users | RLS on, no policies (read only through `is_admin()` and the service role) |
| `site_settings` | `site_id` UNIQUE, name, tagline, description, email, phone, whatsapp, address, hours, `socials jsonb`, announcement, seo_title, seo_description, og_image_url/_public_id/_alt | "flat content" policy (below) + URL-safety checks |
| `offices` | city, `address_lines text[]`, hours, phone, map_url, is_primary | flat |
| `project_categories` | name, slug (unique per site), summary, description, image_*, `capabilities text[]` | flat |
| `projects` | slug (unique per site), title, description, brief, `content jsonb`, category_id → project_categories, client, location, year, area, scope, status, discipline, `spaces text[]`, cover_image_*, `details jsonb`, is_featured, seo_title, seo_description | flat |
| `project_images` | project_id (cascade), url, public_id, alt, display_order | readable when the parent project is published, or by an admin |
| `services` | slug, title, description, category, `capabilities[]`, `content jsonb`, image_*, icon_url/_public_id | flat |
| `process_steps` | title, description, phase, `details jsonb` | flat |
| `stats` | stat_group, value, count, prefix, suffix, label, note, icon | flat |
| `team_members` | name, role, discipline, bio, photo_*, is_lead | flat |
| `faqs` | question, answer | flat |
| `media_items` | placement (check: banner/gallery/reel/residences), kind (image/video), url, public_id, alt, title, caption, category, `meta jsonb` | flat |
| `post_categories`, `post_tags` | post_type (blog/news/research/journal), name, slug (unique per site and type) | flat |
| `posts` | type, slug (unique per site and type), title, excerpt, `content jsonb`, featured_image_*, author, author_source, category_id, published_at (date shown), read_time, seo_title, seo_description, seo_og_image_url, `details jsonb` | flat |
| `post_tag_links` | (post_id, tag_id) PK | readable when the parent post is published |
| `content_blocks` | key (`^[a-z0-9_]+\.[a-z0-9_]+$`, unique per site), `data jsonb` | flat |
| `block_defaults` | (site_id, key) PK, `data jsonb` | admins can SELECT; written only with the service key (sync script) |
| `product_categories`, `products` | Atrangi shop (see 2.3); composite FK (site_id, category_id) so a product can only sit in its own site's category | flat |
| `enquiries` | name, email, phone, topic, message (length checks), `meta`, status (new/read/responded/archived), `ip inet`, notified_at | admins can SELECT, UPDATE and DELETE; **no INSERT for API roles** (RPC only) |
| `subscribers` | email (unique per site, case-insensitive), ip | admins can SELECT and DELETE; inserts through the RPC only |
| `publish_queue` | site_id, entity (check list), entity_id, action (upsert/delete/reorder), `payload jsonb`, label, status (draft/scheduled/published/cancelled/failed), publish_at, `tags[]`, error, published_at, published_via (admin/schedule), revalidate_status (pending/ok/failed), revalidate_request_id, revalidate_attempts, created_by | admin only |
| `preview_tokens` | site_id, `token_hash` UNIQUE, expires_at (now + 30 min) | admin only |
| `media_trash` | `public_id` UNIQUE, reason | admin only |

**The "flat content" policy** (a loop in `20261001100100_content.sql`, repeated for products): `SELECT` for anon and authenticated is `using (is_published or is_admin())`; `INSERT`, `UPDATE` and `DELETE` for authenticated require `is_admin()`. Every content table also has the trigger `touch_row()`, which stamps `updated_at` and `updated_by = auth.uid()`. Indexes are `(site_id, is_published, display_order)` on every table.

### 5.2 Functions and RPCs

| Function | Who can call it | Purpose |
|---|---|---|
| `is_admin()` | anon, authenticated (security definer) | `exists admins where user_id = auth.uid()` |
| `touch_row()` | trigger | updated_at / updated_by |
| `apply_publish(uuid[])` | authenticated (checks `is_admin`) | applies queue items all or nothing; returns `(site_id, revalidate_url, tags[])` for each site |
| `_apply_item(id, via)` | internal | locks the row; checks the target row belongs to the same site. **reorder** sets `display_order = position` from `payload.ids`. **delete** removes the row. **upsert** lays the payload over the live row (so a partial payload never nulls columns), builds the column list from `pg_attribute` and does `INSERT … ON CONFLICT (id) DO UPDATE`. For projects it replaces `project_images` from `payload.images`; for posts it replaces `post_tag_links` from `payload.tag_ids`. It sends public_ids that are no longer used to `media_trash` and marks the item published with `revalidate_status = 'pending'`. |
| `_children(entity, id)` | internal | folds child rows (images / tag_ids) into the row JSON |
| `_public_ids(jsonb)` | internal | every string under a key ending in `public_id`, at any depth |
| `_still_referenced(public_id)` | internal | scans every table that has a `*public_id` or jsonb column, plus open drafts |
| `publish_due()` | pg_cron `* * * * *` | applies due scheduled items, each in its own subtransaction (a failure sets status `failed`); then `_revalidate_pending()`; then purges old tokens |
| `_revalidate_pending()` | internal | settles `net._http_response`; sends one pg_net POST per site with the tags merged; at most 3 attempts |
| `get_preview_drafts(site, token)` | anon, authenticated | checks the token hash and expiry; returns the open drafts (entity, entity_id, action, payload) |
| `submit_enquiry(site, name, email, message, phone?, topic?)` | anon, authenticated | trims and validates (errcode `P0422`, with the field name as `hint`); takes the IP from `request.headers` (cf-connecting-ip / x-forwarded-for / x-real-ip); inserts |
| `subscribe(site, email)` | anon, authenticated | same pattern; `ON CONFLICT DO NOTHING`, so it does not reveal who is already subscribed |
| `submission_rate_limit()` | trigger on enquiries and subscribers | at most 5 per IP per 10 min, at most 50 per site per hour (errcode `P0429`) |
| `notify_enquiry()` | AFTER INSERT trigger | pg_net POST to `admin_hook_url` (from Vault) |
| `search_content(site\|null, query)` | authenticated (security invoker, so RLS applies) | ILIKE search with escaping, 2–100 characters, limit 20 |
| `is_safe_url(text)` | used in CHECKs | http(s), mailto, tel (`;ext=`), `/path`, `#anchor`; no control characters or backslashes |
| `is_dangerous_scheme(text)` | used in CHECKs | `javascript:`, `vbscript:`, `data:<mime>` |
| `first_unsafe_url(jsonb)` | used in CHECKs and the trigger | walks the jsonb; rejects a dangerous scheme anywhere, or an unsafe value under keys matching `(urls?\|hrefs?\|links?\|src\|website\|whatsapp)$` |
| `publish_queue_check_urls()` | BEFORE INSERT/UPDATE on publish_queue | rejects an unsafe draft at save time (`P0422`) |
| `media_trash_due(before, limit)` | service_role | removes trash rows whose public_id is in use again; returns at most 100 to delete |
| `products_single_statement()` | trigger | ticking a new statement product un-ticks the previous one |

**Vault secrets:** `revalidate_secret`, `hook_secret`, `admin_hook_url`. **Extensions:** `pg_cron`, `pg_net`, `pgcrypto` (`extensions.digest`, `gen_random_bytes`). **Storage buckets:** none; all media is on Cloudinary. In `supabase/config.toml` the storage bucket sections are commented out.

### 5.3 Migrations (in order)

| File | Content |
|---|---|
| `20261001100000_core.sql` | extensions, `touch_row`, `sites`, `admins`, `is_admin`, the 5 site rows |
| `20261001100100_content.sql` | every content table, indexes, triggers, RLS |
| `20261001100200_enquiries.sql` | enquiries, subscribers, rate limit, RLS |
| `20261001100300_publishing.sql` | publish_queue, preview_tokens, media_trash, the publish engine, preview RPC, Vault secret, cron |
| `20261002090000_enquiry_notify.sql` | hook_secret, the `notify_enquiry` trigger |
| `20261002120000_post_details.sql` | `posts.details jsonb` |
| `20261025090000_kanzariya_no_stats.sql` | module cleanup |
| `20261025090100_data_api_grants.sql` | explicit table grants for the API roles (newer Supabase images no longer grant them by default) |
| `20261025100000_qa_fixes.sql` | revalidate error reset, `submit_enquiry`, `block_defaults`, `search_content` |
| `20261027100000_url_safety.sql`, `…100250_url_safety_v2.sql` | URL-safety functions, checks and trigger; clears existing unsafe values |
| `20261027100100_search_all_sites.sql` | search across all sites |
| `20261027100200_subscribe_rpc.sql` | `subscribe()` |
| `20261027100300_rpc_only_submissions.sql` | drops the public insert policies and revokes INSERT |
| `20261101100000…100300_atrangi_*.sql` | products and categories, seed data, home picks / statement piece, retiring the auth panel block |
| `20261101200000_kanzariya_residences.sql` | placement CHECK |
| `20261101200100_media_trash_references.sql` | `_still_referenced`, safer trash, `media_trash_due` |
| `20261101210000_lock_sites_config.sql` | `sites` becomes read-only for admins |

SQL self-tests: `admin/supabase/tests/{publishing,url_safety,media,rpc_only_submissions,subscribe,sites_locked,atrangi_catalogue}_test.sql`. Each runs in a transaction that is rolled back. The runbook is in `admin/docs/local-database.md` (Self-check).

---

## 6. Permissions, roles and server-side write authorisation

- **One role: admin.** Membership is a row in `public.admins`. There are no editor, reviewer or viewer roles, no permissions per site or per module, and no approval step. Every admin can do everything on every enabled site. The audit trail is `updated_by` on rows, plus `publish_queue` (`created_by`, history of payloads).
- **Server actions** (`'use server'` in `features/*/actions.ts`) always call `requireAdmin()` first. They then use the **user's own Supabase client**, so RLS applies with `is_admin()`. The service key is never used for content.
- **Service key** (`lib/supabase/service.ts`) is used only in the two machine-to-machine routes, which check their secrets with `timingSafeEqual` (`secretMatches`):
  - `/api/hooks/enquiry`: `x-hook-secret` = `HOOK_SECRET`;
  - `/api/cron/media-cleanup`: `Bearer CRON_SECRET`.
- **Layers of defence on a write:**
  1. Zod in the browser.
  2. The same Zod on the server, rebuilding the payload (`validateDraft`).
  3. `saveDraft` checks that the site exists and that the entity row and draft belong to that site.
  4. The DB trigger checks URLs in the draft.
  5. `_apply_item` checks the row's site again.
  6. CHECK constraints on the live tables (URL safety, lengths, enums).
  7. RLS.
- **Site to DB:** anon key only. Submissions go only through the RPCs (direct INSERT is revoked). The revalidate endpoint needs the shared secret.
- `NEXT_PUBLIC_ENABLED_SITES` (`config/enabled-sites.ts`) hides sites in this deployment. This is a UI and routing filter (404), **not** a security boundary: an admin can still reach every site's rows through RLS.

**Env vars** (`admin/env.example.txt`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_ENABLED_SITES`, `REVALIDATE_SECRET`, `HOOK_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CONTACT_ADMIN_EMAIL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CRON_SECRET`, `BUILD_STANDALONE`. The site needs the Supabase URL and publishable key, `REVALIDATE_SECRET` and `NEXT_PUBLIC_SITE_URL` (`admin/docs/release-checklist.md` §2).

---

## 7. Worth reusing as is

**Admin**

| What | Path | Why |
|---|---|---|
| Field-descriptor engine | `admin/src/lib/fields.ts` + `components/forms/fields-renderer.tsx` + `components/forms/fields/*` | one definition gives UI, validation and row mapping; covers list, group, image and gallery |
| Form hook | `admin/src/lib/form.ts`, `lib/form-context.ts` | TanStack `createFormHook` wired to the field components |
| Generic edit screen + publish bar | `features/publishing/components/entity-form.tsx`, `publish-bar.tsx`, `use-publisher.ts` | draft, preview, schedule and publish for any entity |
| Server publish actions | `features/publishing/actions.ts`, `lib/publish/{validate,editable,tags,revalidate}.ts` | saveDraft, publishNow, schedule, discard, retry, deleteEntity, reorder, createPreviewLink |
| Publishing SQL engine | `supabase/migrations/20261001100300_publishing.sql` (with the fixes in `20261025100000` and `20261101200100`) | generic `_apply_item` for any table, cron schedule, retry for revalidation |
| URL safety in SQL | `20261027100250_url_safety_v2.sql` | protects against XSS in links at the database level |
| RPC-only form submission + rate limit | `20261025100000_qa_fixes.sql` §3, `20261027100200`, `20261027100300`, `20261001100200` | contact and newsletter forms without a server function per submission |
| Signed Cloudinary upload + cleanup | `features/media/*`, `app/api/cron/media-cleanup/route.ts`, `media_trash` SQL | |
| Rich text | `components/lexical/*`, `lib/lexical/{schema,normalize,nodes,theme}.ts` | whitelisted Lexical with paste normalisation |
| Auth gate | `src/proxy.ts`, `lib/auth.ts`, `app/logout/route.ts`, `lib/safe-path.ts` | |
| Utilities | `lib/action-result.ts` (`runAction`, `errorMessage`), `lib/pagination.ts`, `hooks/use-unsaved-changes.tsx`, `components/layout/page-container.tsx`, `components/ui/list-pagination.tsx`, `lib/email.ts` (escaped HTML templates), `lib/supabase/service.ts → secretMatches` | |

**Public site**

| What | Path |
|---|---|
| Tagged cached read client + draft-mode switch | `mahesh-consultant/src/lib/supabase/db.ts` |
| Laying drafts over live rows | `mahesh-consultant/src/lib/preview.ts` |
| Preview entry, exit and bar | `src/app/api/preview/route.ts`, `api/preview/exit/route.ts`, `src/components/PreviewBar.tsx` |
| Revalidate endpoint | `src/app/api/revalidate/route.ts` |
| Block read with fallback to defaults | `src/lib/blocks.ts` + `src/content/defaults.ts` |
| Lexical renderer | `src/lib/lexical/renderNodes.tsx`, `src/components/RichContent.tsx` |
| Safe links / images | `src/lib/safe-href.ts` (`safeLinkHref`, `httpUrl`), `src/lib/safe-path.ts`, `src/components/ui/SafeImage.tsx`, `src/lib/cloudinary/imageLoader.ts` |
| Contact submit via RPC with honeypot | `src/lib/contact/submit.ts`, `src/lib/validation/contact.ts` |

For ePhoenix (one site) the multi-site plumbing can be dropped: `sites` rows, `enabled-sites.ts`, `site-capabilities.ts`, `sites`/`hideOn` on fields, `site_id` columns and the copy-project feature. The mechanisms above stay the same.

---

## 8. Weak spots: do not copy these

**Security and correctness**
1. **The queue can be bypassed.** RLS grants admins direct INSERT, UPDATE and DELETE on the live content tables (`20261001100100_content.sql` policy loop). Anyone with an admin session and the public key can PATCH live rows, skipping the draft, history and revalidation. The CHECK constraints in `url_safety*` were added afterwards to limit the damage. Enquiry delete already writes directly from the browser (`features/enquiries/components/delete-enquiry.tsx:28`). **Better:** allow only `apply_publish` (security definer) to write live tables; admins get SELECT only.
2. **Preview is site-wide and the token sits in the URL.** It shows every open draft (`get_preview_drafts` returns everything for the site), the token sits in a query string (`createPreviewLink`), and the cookie stores the raw token. Scope the preview to the draft being edited and pass the token in a POST or a fragment.
3. **Order in preview differs from the live site.** `withDrafts` always sorts by `display_order` (`mahesh-consultant/src/lib/preview.ts:51-52`). Lists ordered another way rely on each caller sorting again (posts do, `lib/data/posts.ts:43`). A brand-new draft has no `display_order`, so it jumps to the top in preview but appears in a different place once published.
4. **One `REVALIDATE_SECRET` is shared by every site and the admin** (`admin/docs/release-checklist.md` §2). Leaking it from one site exposes all of them.
5. **No roles and no approval step.** There is a single `admins` table (see section 6).
6. **Stale UI text:** `createPreviewLink` and `revalidateSite` tell users to "set it on the Sites page" (`features/publishing/actions.ts:246`, `lib/publish/revalidate.ts:35`), but that page was removed (`20261101210000_lock_sites_config.sql`). `moduleOptions` / `postTypeOptions` in `config/nav-config.ts` are now unused.
7. **No rollback.** History keeps every published payload but there is no Restore action.
8. **Reorder and delete publish immediately** and skip draft and preview (`actions.ts → reorder, deleteEntity`). Reorder uses arrow buttons only, and is disabled while a group tab is active.
9. **Leftover TODOs** in "ponytail" comments: no CAPTCHA (`20261001100200_enquiries.sql`), no subscriber export (`subscribers/page.tsx`), no drag and drop in galleries (`image-field.tsx:208`), no cross-row reference check (fixed later). `projects.is_featured` exists but no site uses it.

**Compute and cost**

10. `pg_cron` runs `publish_due()` **every minute, forever** (`20261001100300_publishing.sql`, last line). It is cheap but constant. For one site, keep a cron only while something is scheduled or pending revalidation, or check every 5 minutes.
11. `_still_referenced()` scans every table with a jsonb or `*public_id` column (`to_jsonb(t)` on every row) for **each** dropped image, and `media_trash_due` repeats that for each trash row (`20261101200100_media_trash_references.sql`). This is fine at hundreds of rows but grows as rows × images. Use a `media_assets` table with reference counts or foreign keys instead.
12. The site's `loadPosts` fetches **all** `post_tag_links` rows, with no site or post filter (`mahesh-consultant/src/lib/data/posts.ts:24`).
13. The hero `useCanvasRenderer` runs a `requestAnimationFrame` loop **all the time**, even when nothing changes (`mahesh-consultant/src/hooks/useCanvasRenderer.ts:53-63`). Draw only on scroll or resize. The `ImageLightbox` autoplay uses `setInterval` (`components/ui/ImageLightbox.tsx:134`); it is acceptable while open but must be cleared.
14. The subscribers page loads every row with no pagination (`subscribers/page.tsx`).
15. Collection list pages run up to 5 queries per render (count, page, all ids for reorder, group values, draft-only check) in `app/dashboard/[site]/[collection]/page.tsx`. This is acceptable, but the "all ids" and "group values" queries grow with table size.

No polling loops were found in the admin. Search is debounced (250 ms), and lists refresh through `router.refresh()` after an action.

---

## 9. `admin-heni/`: what it has that `admin/` does not

`admin-heni` is an **older** worktree. It lacks `admin`'s pagination (`lib/pagination.ts`, `ui/list-pagination.tsx`), the Lexical paste normaliser (`NormalizePlugin.tsx`, `lib/lexical/normalize.ts`) and the migration `20261101210000_lock_sites_config.sql`.

The **only feature unique to it** is the **Sites page**:
- Files: `admin-heni/src/app/dashboard/sites/page.tsx`, `admin-heni/src/features/sites/{actions.ts,schema.ts,components/site-form.tsx}`.
- For each site it lets an admin edit `domain` (validated as a bare hostname), `revalidate_url` and `preview_url` (http(s)), and `modules` / `post_types` as checkboxes.
- Saves go straight to `sites` (no queue), followed by `revalidatePath('/dashboard','layout')`.

`admin` removed this on purpose: letting the panel edit `revalidate_url` allowed the admin's server to be pointed at any address (SSRF), as explained in the comment in `20261101210000_lock_sites_config.sql`. If ePhoenix needs editable site configuration, restrict it to a fixed allow-list of hosts, or to an owner role.

---

## 10. Gaps to close for ePhoenix: modules Mahesh does not have

The brief says the user controls every element. A 1:1 copy of Mahesh does **not** cover this. These need to be designed on top of the Mahesh mechanisms (the same queue, field engine and preview):

| Need | Mahesh today | Suggested model (same publish flow) |
|---|---|---|
| Header and footer navigation | hard-coded arrays | `content_blocks` key `global.nav` / `global.footer_links` with a `list` field {label, href (`url` or `/path`), children list} |
| Theme (colours, fonts, radius) | site CSS | `site_settings.theme jsonb` (or a `global.theme` block) using `color` fields; the site writes them as CSS variables in the root layout. The admin already has `components/forms/fields/color-field.tsx`, which is **not** wired into `FieldDef` yet. |
| Section order and visibility for each page | fixed in components | a `page_sections` model: rows of {page, section_key, display_order, is_published, data} using the existing reorder and `is_published` |
| New pages | none | a `pages` collection {slug, title, seo, sections[]} rendered by a catch-all route |
| Live side-by-side preview | new tab, manual reload | an iframe of the site in draft mode, refreshed after each Save draft (no polling) |
| Preview scoped to one draft | site-wide | pass `queue_id` with the token; `get_preview_drafts` returns only that draft |
| Roles and approval | single admin | `admins.role` (owner/editor) checked in `apply_publish` |
| Rollback | none | "Restore" in History: copy a past published payload into a new draft |
