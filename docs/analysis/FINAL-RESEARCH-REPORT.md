# ePhoenix website rebuild: final research report

Compiled 2026-11-11 by the team lead, from the four research reports by the team. Nothing has been built yet. This is the research phase only.

## 1. Goal

Rebuild **https://www.ephoenixsolutions.com**, which today is a static Next.js site with every word hardcoded, as a **fully dynamic site**. It gets an admin panel that controls every element and has preview, built to match the **Mahesh Architects admin 1:1 in features**, plus the extras Mahesh lacks.

## 2. Decisions made

| # | Decision | Source |
|---|---|---|
| D1 | **Base design:** `it-support-website-template` ("Quiet Systems"), ported from the **upstream native CSS build**, with no GSAP or Lenis. | `template-selection.md` §4, §10 |
| D2 | **Hero:** `app-landing-page-template` `#hero` ("Linea"): full-bleed photo, dark shade, big headline, proof line, 2 CTAs, and short "AI at work" messages gliding along curves. Chosen by the user. Preview: https://8b.com/templates/linea/demo.html | `hero-proposal.md` §5 |
| D3 | **Admin feature baseline:** the Mahesh admin 1:1, plus the gap modules in §5 below. | `mahesh-admin-features.md` |
| D4 | **Team ownership:** ephoenix owns all UX, design and template work. heni works on backend, admin and database, and not on UX until the user says otherwise. the team lead handles planning, review and git. | User instruction |

## 3. The current site in brief

- **Pages:** 64 URLs.
  - 38 service pages (in 8 categories)
  - 7 industry pages
  - 6 case studies
  - 3 blog posts
  - Home, About, Clients, Contact
  - 4 listing pages
  - 2 legal pages
- **One flexible layout for all 38 service pages:** they share one set of section types (hero, problem cards, capability grid, numbered process, "who this is for" personas, quote, testimonials, FAQ, CTA banner), but in a different order and with a different number of items on each page. So the content model must be an **ordered list of typed section blocks per page**, not a fixed form.
- **Reused on many pages:** the lead form (`fullName`, `email`, `phoneNumber`, `companyName`, `projectDetails`, `agreeToMarketing`), testimonials, FAQs, counters and client logos.
- **Brand:**
  - Colours: `#0d99ff` and `#085c99`, dark `#1e1d28`, tint `#f3faff`.
  - Font: Poppins.
  - Contact details and the Ahmedabad address are recorded in the audit.
- **Accessibility note:** `#0d99ff` fails contrast as text on white (2.99:1). Use `#085c99` for accents on light backgrounds and `#0d99ff` on dark ones. `#0d99ff` buttons get dark text.

Details: `current-site-audit.md`.

## 4. What Mahesh's admin gives us (copy 1:1)

- **Architecture:**
  - A Next.js admin talks to the sites only through Supabase, plus one cache-clear call (`POST /api/revalidate`).
  - The sites read published rows with the anon key, and RLS (row-level security) shows them nothing else.
  - Pages are cached by tag and cleared when something is published.
- **Draft and publish:**
  - Saving writes to `publish_queue` and never touches the live tables.
  - "Publish now" runs the `apply_publish()` RPC. "Publish later" is handled by `pg_cron`.
  - There is history, retry and discard.
- **Preview:**
  - A short-lived hashed token and the `get_preview_drafts()` RPC.
  - The site uses Next.js draft mode and lays the drafts over the live rows.
- **Forms as data:** one `FieldDef[]` list drives the form UI, the Zod validation (in the browser and on the server) and the row mapping. About 90 forms all render through one `EntityForm`.
- **What it covers:**
  - Site settings
  - Page content blocks
  - Collections: projects, posts, services, team, stats, FAQs, offices, media, categories, tags and products
  - A Lexical rich-text editor
  - Media through Cloudinary signed uploads

Details and file paths: `mahesh-admin-features.md`.

## 5. Gaps: what we must add beyond Mahesh

Mahesh does **not** let the user control every element. These are hardcoded in the Mahesh site, so we add them on the same queue, field engine and preview:

| Need | Model |
|---|---|
| Header, mega-menu and footer links | an editable `global.nav` / `global.footer_links` list (label, href, children) |
| Theme (colours, font, radius) | `site_settings.theme`, written out as CSS variables in the root layout |
| Section order and visibility per page | `page_sections`: ordered, typed blocks with `is_published`, reorderable |
| New pages | a `pages` collection plus a catch-all route |
| Live side-by-side preview | an iframe of the site in draft mode, refreshed after each save (no polling) |
| Preview of a single draft | the token scoped to one `queue_id` |
| Roles and approval | owner and editor roles, checked inside `apply_publish` |
| Rollback | "Restore" a past published version as a new draft |
| Lead inbox | form submissions stored in the database, an admin inbox, and an email notification |
| SEO | per-page meta and OG fields, plus `sitemap.xml`, `robots.txt` and 301 redirects generated from the database |

## 6. Mahesh weak spots we will NOT copy

- RLS lets admins write live tables directly, which skips the draft queue. In our build, only `apply_publish` may write live rows.
- The preview shows every open draft on the site, and the token sits in the URL.
- There is one shared revalidate secret and only one admin role.
- `pg_cron` runs every minute, even when nothing is scheduled.
- Image-reference checks scan whole tables, and the `post_tag_links` query has no filter.
- The hero runs an animation loop all the time.
- Some admin UI text still refers to a "Sites page" that was removed.

## 7. Home page layout (final)

1. **Hero:** the Linea hero restyled to the brand.
   - Shade `#1e1d28`, accent `#0d99ff`, Poppins.
   - Chips use it-support's 14px cut corner.
   - Up to 3 messages. The 2nd message only shows on screens 1440px or wider, and the admin warns the editor about this.
2. **Client logo strip:** any number of logos, greyscale, each with an optional link.
3. **Why ePhoenix:** it-support's `#security` panel, with a stat row whose numbers are rendered on the server, so they never show "0+".
4. **Our expertise:** it-support's ruled service rows, any number.
5. Case studies
6. Testimonials
7. FAQ
8. Contact, with it-support's ring.

**Still to design (ephoenix), in the template's own style:**
- mega-menu
- logo wall
- stat row
- testimonials
- persona cards
- numbered process
- case-study facts strip
- blog card and article layout
- service-selector form
- dark mode

## 8. Open questions for the user

Recommended defaults are in **bold**. I'll use them unless you say otherwise.

1. **Web addresses:** keep all 64 URLs exactly as they are? **Yes, for SEO.**
2. **Content:** copy the current text 1:1, or will the client rewrite it? **Copy 1:1, then edit in the admin.**
3. **Lead form:** which email gets submissions, and does a CRM also need them? *Needs your answer.*
4. **Hosting:** **Vercel + Supabase**, the same as Mahesh?
5. **Database:** **a dedicated Supabase project for ePhoenix**, or share the Mahesh one?
6. **Images:** **Supabase Storage**, or Cloudinary like Mahesh?
7. **Font:** **Poppins**, or the template's Asta Sans?
8. **Footer credit:** keep or **remove** "Design: 8B"? MIT only requires the notice to stay in the source.
9. **Hire Dedicated Teams pricing slider:** keep or **drop**?
10. **Dark mode:** **keep**? The current site has one.
11. **Firefox:** with the native CSS build, Firefox gets no scroll animations (the full page still works). **Accept**, or use the heavier GSAP build?
12. **Hero messages:** real figures for the 3 "AI at work" messages. *Needs your answer, or a placeholder until the client gives them.*

## 9. Proposed next phase (when you approve)

1. The team lead writes the build plan: data model, block library, routes and file ownership per teammate.
2. **heni** builds the backend and admin: Supabase schema, RLS, the publish/preview RPCs, the field engine, admin modules and tests.
3. **ephoenix** builds the public site's UX: ports the it-support native build and the Linea hero into Next.js components driven by the blocks.
4. The team lead reviews each piece and handles git on a feature branch, only when you ask.

## 10. Report index

All files are in `/home/dhvanil/ephoenix/website/docs/analysis/`. The paths in them use two placeholders: `<templates>` is the local 8B template library, and `<mahesh-source>` is the Mahesh Architects source folder.

| File | Author | Contents |
|---|---|---|
| `current-site-audit.md` | team lead | Pages, section anatomy, brand, entities, SEO |
| `mahesh-admin-features.md` | heni | The 1:1 admin feature inventory, database, preview, weak spots, gaps |
| `template-selection.md` | ephoenix | Base template scoring, section map, tokens, licence, upstream vs local |
| `hero-proposal.md` | ephoenix | Hero shortlist, scores, adaptation plans (final: §5, app-landing) |
| `hero-options.md` | heni | Written before the hero task moved to ephoenix. **Not used** for the decision. |
