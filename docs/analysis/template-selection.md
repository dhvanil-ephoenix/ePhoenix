# Template selection: base template for the new ePhoenix public site

Written 2026-11-11 by ephoenix (Task 1 from the team lead). This is a read-only analysis: no template files were changed and nothing was installed, built or run.

**Decision:** use **`it-support-website-template`** as the base. The runner-up is **`design-studio-website-template`**.

**Which version to port** (updated the same day, see §10): the **current upstream `index.html`**, which uses CSS scroll-driven animations and no libraries. The local copy at `<templates>/it-support-website-template/index.html` is the older GSAP build. Upstream still publishes it, unchanged, as `index.gsap.html`. Both builds have the same markup, text and design tokens, so the section map in §5 and the tokens in §6 apply to both.

The main reason is that the new site is built from an **ordered list of typed, repeatable blocks** (see `current-site-audit.md` §3, "Data model conclusion"). it-support is the only shortlisted template where:
- no section depends on a fixed number of items,
- no section has to sit next to a particular other section, and
- every section repeats the same pattern (hairline, heading, lead, then rows or cards).

That lets each section become an admin block that can be reordered, hidden and filled with 3 to 12 items without CSS changes.

---

## 1. Business summary (input for the choice)

Full detail is in the team lead's audit: `/home/dhvanil/ephoenix/website/docs/analysis/current-site-audit.md`. This section only covers what drives the template choice.

- **What ePhoenix does:** an IT services company in Ahmedabad, India. It offers AI/GenAI development, custom software and MVPs, cloud/DevOps, QA, IoT, data/Power BI, digital marketing/SEO and dedicated teams (8 categories, 38 service pages).
- **Audience:** startups building a first product and established businesses. Industries are healthcare, finance, retail, manufacturing, logistics, media and security. Many clients are B2B buyers outside India (for example, the MDLink telemedicine platform in the Caribbean).
- **Tone:** professional, confident and engineering-led. The strongest line in the current copy is a client saying ePhoenix "communicate[s] like engineers, not salespeople". The site should feel calm and exact, not loud.
- **Brand:**
  - Logo: dark-grey "ePhoenix" wordmark with a blue "X" mark (`/images/logo/logo_ephoenix.webp` on the live site, plus a dark-mode variant `logo_black.webp`).
  - Colours: primary `#0d99ff`, secondary `#085c99`, dark `#1e1d28`, tint `#f3faff`.
  - Font: Poppins.
  - The live site has a dark mode (the logo swaps on `dark:`).
- **Page types the template must serve:** home, about, clients, contact, services listing and 38 service details, industries listing and 7 details, case studies listing and 6 details, blog listing and posts, and 2 legal pages.
- **Content that repeats on most pages:** the lead form "Let's Work Together", testimonials, FAQ, a CTA banner, client logos and stat counters.

## 2. How the shortlist was made

- **Catalogue:** 105 template folders in `<templates>/`, indexed by `<templates>/build_index.py`. It builds `index.html` from `https://8b.com/templates/index.json` and keeps only folders that exist locally.
- **Every template** comes from 8B, is MIT licensed, ships as one HTML file with inline CSS/JS, and has `DESIGN.md`, `AGENTS.md`, `README.md`, `CREDITS.md` and `LICENSE`.
- **Candidates:** I kept the ones whose code (not just their name) suits a B2B tech/services firm. I read each one's `DESIGN.md`, `AGENTS.md` (the "Keep" and "Known limits" sections) and `CREDITS.md`. I also parsed each `index.html` for:
  - the section list,
  - item groups the CSS fixes to a set count (`data-8b-fixed`, `:nth-of-type` and `:nth-child` rules),
  - text inside JavaScript,
  - ARIA use, skip link, reduced-motion handling, and external scripts.
- **Not shortlisted:** `graphic-design-studio`, `motion-design-studio` and `product-landing-page`. They are portfolio or product showcases with no services, FAQ or lead-form structure for a firm with 38 services.

## 3. Scored shortlist

Each criterion is scored 1 to 5 (5 is best).
- **a. Business/brand fit:** how well it suits ePhoenix and its brand.
- **b. Coverage:** how many of the current site's sections it covers.
- **c. Admin data:** how cleanly each section maps to admin-editable, variable-length data.
- **d. Quality/performance:** code, accessibility, responsiveness and animation weight.
- **e. License:** whether we can use it commercially for a client.

For a block-built CMS site, (c) breaks ties.

| # | Template (path under `<templates>/`) | a | b | c | d | e | Total /25 | Deciding facts from the code |
|---|---|---|---|---|---|---|---|---|
| 1 | `it-support-website-template/`, scored as the **upstream native build** (see §10) | 4 | 4 | 4 | **5** | 5 | **22** | Built for a managed IT firm. All copy is in HTML, none in JS. Upstream has 4 groups fixed to a set count (services list 8, phone facts 3, security 5, team 5). Each is locked only by per-item CSS values that a port can generate from the item's index. No animation library, motion off for reduced-motion users, a complete static page in Firefox. Skip link, 41 `aria-*` attributes, native `<details>` FAQ. The local GSAP copy scores c 5 / d 4, also 22 in total (§10). |
| 2 | `design-studio-website-template/` | 4 | **5** | 2 | 4 | 5 | 20 | Best section match: work, long-term clients, services, process, studio/careers, journal (blog), FAQ, contact. Its lead even says "brand, product and AI studio". But it has **6 fixed-count groups** (work 5, services 5, method 4, journal 4+4), 49 `:nth-of-type` rules and one-word display headings sized by `--len`. Also `hero` must stay directly above `statement` (the photo flies into the statement's dot), so blocks can't be freely reordered. No animation library: it uses CSS scroll-driven animations. |
| 3 | `smart-home-website-template/` | 3 | 4 | 3 | 3 | 5 | 18 | Premium tech-services feel (indigo bands, one accent). Has systems, projects, process, plans, testimonials, FAQ and contact. The house stack only works with exactly 4 cards, scenes with 4, and 3 fixed groups in total. `mix-blend-mode` and `backdrop-filter` can drop frames on weak phones (`AGENTS.md`, Known limits). |
| 4 | `coding-school-website-template/` | 2 | 3 | 4 | 3 | 5 | 17 | No fixed groups. Has testimonials ("stories"), mentors and projects. But the warm orange/plum palette and uppercase "timetable" type are off-brand, it is the heaviest file (161 KB), and the course pin takes about 4,240 px of scroll on desktop. |
| 5 | `marketing-agency-website-template/` | 2 | 3 | 2 | 4 | 5 | 16 | An editorial research-report concept. "Exactly six signals" is written into keyframes, and the field notes need exactly five photos. Session dates are hardcoded. |
| 6 | `app-landing-page-template/` | 2 | 2 | 2 | 4 | 5 | 15 | Single-product consumer app. 4 fixed groups (3/5/8/3). Strong accessibility (143 `aria-*` attributes), but the wrong shape for a services firm. |
| 7 | `creative-agency-website-template/` | 2 | 3 | 2 | 2 | 5 | 14 | Fashion/editorial, black on white. 8 and 6 fixed groups, 88 `:nth-*` rules, and a wordmark split into one span per letter. **No form and no FAQ**, and no skip link. |
| 8 | `saas-landing-page-template/` | 2 | 2 | 1 | 3 | 5 | 13 | Warm brown product page. The wordmark is drawn as SVG paths in six places, and it has 5 fixed groups (18 chips, 5 columns, 8 tiles and more). No skip link. |

## 4. Recommendation

### Pick: `it-support-website-template`

Files: `index.html`, `DESIGN.md`, `AGENTS.md` and `CREDITS.md` in `<templates>/it-support-website-template/`.

1. **It matches the content model.**
   - Every section has the same anatomy: a hairline, an `h2.m-text-3`, a `p.m-text` lead, then a `<ul>`/`<ol>` of identical items (`.inv-item`, `.off-cell`, `.sec-item`, `.case`, `.person`, `details`).
   - Each one maps directly to a block with a heading, a lead and an `items[]` array.
   - In the local GSAP build, the scene scripts (`scene:inventory` line 1676, `scene:offices` 1696, `scene:security` 1736, `scene:cases` 1755, `scene:team` 1775) query all matching items, so 3 or 9 items both work.
  - In the upstream native build, the scene scripts also loop over all items. The four groups the CSS fixes to a count are lifted by generating each item's values from its index (§10).
   - No section depends on its neighbour, so blocks can be reordered per page. The 38 service pages need exactly that.
2. **Right business, right tone.**
   - It was written for an IT services firm. `DESIGN.md` describes "calm precision… reads like a firm that fixes things quietly", which suits "engineers, not salespeople".
   - It has a single accent colour, so the brand blue can replace the orange without redesigning the page.
3. **Accessibility and code quality.**
   - Skip link, `aria-labelledby` on every section, native `<details>` FAQ, and labelled form fields with `autocomplete`.
   - With reduced motion the page reads in full (`AGENTS.md`, "Keep").
   - A per-scene failure guard: if a scene throws, its changes are reverted and the content still shows (the `motion-queue` part).
4. **The fewest things to undo.** Its hardcoded constraints are small and listed in `AGENTS.md`:
   - The phone number is sized by `--len`.
   - The price script reads `data-rate` and formats in GBP.
   - Five team rows are placed by `:nth-child`.
   - In the upstream native build only: four groups fixed to a set count (§10).

   A React port computes all of these from data (string length, a settings currency, the item index).

**What it lacks** (we design these in its own pattern; see §5):
- logo wall
- stat counters
- testimonial quotes
- blog cards and article layout
- mega-menu
- case-study detail layout
- dark mode

The runner-up lacks most of these too: neither has stats or testimonials, and the runner-up has no dark mode either.

### Runner-up: `design-studio-website-template`

Files are in `<templates>/design-studio-website-template/`.

**Choose it instead if the user values visual impact on the home page over admin flexibility.**
- It covers more of the current site out of the box:
  - `#work`: case study cards with image, tag, name and line.
  - `#again`: long-term clients.
  - `#capabilities`: service cards with tags.
  - `#method`: process.
  - `#studio`: team and open roles.
  - `#journal`: blog.
- It loads no animation library.

**Costs:**
- Every scroll scene counts its items in CSS (`data-8b-fixed="5"` and `"4"`, 49 `:nth-of-type` rules).
- The hero only works directly above the statement.
- The display words "Hello", "Let's talk" and "Bye" are sized by character count.

Making all of that work for an admin who adds a sixth case study or reorders blocks means rewriting most of the scenes. That is the brute-force path the team rules ask us to avoid.

### Why not the others

- **smart-home:** count-locked stacks (exactly 4 houses, 4 scenes) and GPU-heavy filters.
- **coding-school:** off-brand palette and type, the heaviest file, and a very long pin.
- **marketing-agency** and **creative-agency:** editorial agency concepts locked to fixed counts. creative-agency has no form or FAQ.
- **app-landing** and **saas-landing:** single-product pages.

## 5. Section-by-section map

Current pages and sections come from `current-site-audit.md` §3. Template sections are in `it-support-website-template/index.html` (line numbers given).
- **Reuse:** the template section works with new data only.
- **Adapt:** same markup and CSS pattern, small changes.
- **Design new:** not in the template. Build it with the template's own tokens and the hairline + heading + lead + items pattern, so it looks native.

### Shared layout

| Current element | Template source | Action |
|---|---|---|
| Header with Services and Industries mega-menus, CTA | `#nav` (line 1225), `section-script:nav` (1577): wordmark, 4 links, CTA pill, full-screen dark menu overlay | **Adapt** the bar and overlay. **Design new**: the mega-menu panel (8 service categories with their services, plus 7 industries) as a dark panel built like the overlay, with hairline rows. |
| Footer: contacts, hours, social, recognition badges, quick links, industries, services | `#footer` (1486): wordmark sentence, 4 link columns, base line | **Adapt.** Columns become admin link groups. **Design new**: a row for the recognition badges. |
| Lead form "Let's Work Together" (`fullName`, `email`, `phoneNumber`, `companyName`, `projectDetails`, `agreeToMarketing`) | `#contact` (1451): ring visual, contact details, form (`name`, `company`, `contact`, `size`, `message`), `section-script:contact` (1664) | **Adapt.** Rename the fields to the current names, add the consent checkbox, and post to a Supabase-backed server action instead of the demo thank-you. |
| Testimonials (repeated on most pages) | none (`#cases` is before/after notes, not quotes) | **Design new:** a quote-card list in the `.case` row pattern (hairline, quote in `m-text-8`, name/role/company in `m-text-4`). |
| CTA banner (per page) | `#line` (1276): dark block with a huge line and 3 facts | **Adapt** as the CTA banner block: a dark band, a large line, a button and optional facts. |

### Home `/`

| Current section | Template section | Action |
|---|---|---|
| 1. Hero: H1 and sub-headline | `#inventory` head (1257): h1, lead, two CTAs | **Reuse** the head. The ruled list below it becomes the "service highlights" (item 4). |
| 2. Trusted by: client logo strip | none | **Design new:** a logo row/wall with hairlines and greyscale logos. The template's no-images-in-icons rule doesn't apply to logos. |
| 3. Why choose ePhoenix: 4 counters and reasons | `#security` (1324): dark cut-corner panel with layered items | **Adapt** the reasons into `.sec-item` rows. **Design new:** a stat row (number in `m-text-3`, label in `m-text-4`), rendered from the database values on the server, so it never shows `0+` before JS runs. |
| 4. Our expertise: service highlights | `#inventory` list `.inv-item` | **Reuse**, one row per service category, linking to its listing anchor. |
| 5. Project success stories (6 cards) | `#offices` (1290): photo grid with caption and "what changed" line, plus a zoom-out scene | **Adapt** into case-study cards. The first card spans 2×2, the rest fill the grid. Any count works. |
| 6. What our clients say | none | **Design new:** the testimonial block (shared, see above). |
| 7. FAQ (6) | `#faq` (1434): native `details` | **Reuse.** |
| 8. Let's work together | `#contact` | **Adapt** (shared lead form). |
| Service selector form (service type → service → specialisation → engagement model), seen on the live home page | none | **Design new** as a step form in the `#contact` form style. Its options come from the services table. |

### About `/about`

| Current section | Template section | Action |
|---|---|---|
| Hero | `#inventory` head without the list | **Reuse** as the "page hero" block. |
| About text | heading + lead pattern | **Reuse** as a "text" block. |
| 4 counters | stat row (designed for home) | **Reuse** the new block. |
| Core values (6 cards) | `#security` rows or `.inv-item` rows | **Reuse.** |
| Team | `#team` (1404) and `scene:team`: names index with a held portrait | **Adapt.** Generate the `grid-row` per index instead of the 5 fixed `:nth-child` rules (local lines 1115–1119). In the upstream native build, also generate the per-person view-timeline names (upstream lines 1280–1297; see §10). |
| Mission / Vision | `#line` dark block or a text block | **Reuse.** |
| Types of custom software (6 cards) | `.inv-item` rows | **Reuse.** |
| Testimonials, lead form | shared | as above |

### Clients `/clients`

| Current section | Template section | Action |
|---|---|---|
| Hero | page hero | **Reuse** |
| Logo wall | logo block (new) | **Reuse the new block** |
| Outcomes (5 metric cards) | stat row (new) | **Reuse the new block** |
| Across every industry (6 cards) | `#offices` grid or `.inv-item` rows | **Reuse** |
| CTA "Ready to build something great" | `#line` CTA banner | **Reuse** |
| Testimonials, lead form | shared | as above |

### Contact `/contact`

| Current section | Template section | Action |
|---|---|---|
| Hero, lead form, FAQ | page hero, `#contact`, `#faq` | **Reuse** |
| Global connectivity (offices/map) | `#contact` details column | **Adapt:** address cards. **Design new:** the map. Use a static image or a link out, not a heavy embed. |

### Services listing `/services`

| Current section | Template section | Action |
|---|---|---|
| Hero | page hero | **Reuse** |
| 8 category groups, each listing its services | `#inventory` ruled list, repeated per category | **Adapt:** one group per category, each with its own heading and `.inv-item` rows linking to the service pages. |

### Service detail `/services/<slug>` (38 pages, ordered blocks)

| Block type (audit §3) | Template source | Action |
|---|---|---|
| Hero (multi-line H1 with highlighted phrase) | page hero | **Adapt:** add a highlight span coloured with the accent token. |
| Problem / "Gap" (3–5 cards) | `#security` dark panel with `.sec-item` | **Reuse** |
| Capabilities grid (4–6) | `.inv-item` rows, or the `#offices` grid when there are images | **Reuse** |
| Process (4–6 numbered steps) | `#cases` `<ol>` with hairline rows | **Adapt:** a numbered step row. |
| Who this is for (3 persona cards) | `.m-card` (the plans card surface with cut corner) | **Adapt** into a 3-column card row. |
| Why ePhoenix / proof (optional) | `#security` rows or stat row | **Reuse** |
| Pull quote (optional) | `#line` dark block, large line | **Reuse** |
| Testimonials, FAQ, CTA banner | shared / `#faq` / `#line` | **Reuse** |

### Industries `/industries` and `/industries/<slug>`

| Current section | Template section | Action |
|---|---|---|
| Listing (7 cards) | `#offices` grid | **Reuse** |
| Detail sections: dilemma, ecosystem, platforms (4), outcomes (4) and performance signals, related case studies, testimonials, FAQ | the same block library as services; outcomes and signals use the stat row; related case studies use the `#offices` grid | **Reuse** |
| Tech frameworks (logos) | logo block (new) | **Reuse the new block** |

### Case studies `/case-studies` and `/case-studies/<slug>`

| Current section | Template section | Action |
|---|---|---|
| Listing (6 cards) | `#offices` grid | **Reuse** |
| Detail meta facts (duration, industry, services, technologies) | none | **Design new:** a facts strip (4 hairline cells, label in `m-text-4`, value in `m-text-8`). |
| Objective, challenges, approach, result, future scalability | heading + lead + `.inv-item` rows; the result can use the `#cases` before→after pattern | **Adapt** |

### Blog `/blog` and `/blog/<slug>`

| Current section | Template section | Action |
|---|---|---|
| Listing cards | none | **Design new:** a post card (cover with the cut corner from `.off-frame`, meta line, title, excerpt). |
| Post (rich text, cover, author, date, tags) | none | **Design new:** an article layout using the template's type scale (`m-text-3` H2, `m-text-8` H3, `m-text` body, `.plus` list markers). |

### Legal `/privacy-policy`, `/terms-of-use`

Use the article layout above.

### Template sections with no current equivalent

| Template section | Proposed use |
|---|---|
| `#plans` (1342): headcount slider × rate | **Use it on "Hire Dedicated Teams"** (developers × monthly rate) only if the user wants public pricing. Otherwise drop it. The script's GBP formatting must use a currency from site settings. |
| `#line` huge phone number | Make it the CTA banner variant. Compute the number's font size from the string length instead of `--len`. |

### Must design (summary)

These eleven pieces aren't in the template; each is built in its own pattern:
1. mega-menu
2. client logo wall and strip
3. stat/counter row (server-rendered)
4. testimonial quote list
5. persona card row
6. numbered process row
7. case-study facts strip
8. blog post card
9. article / rich-text layout
10. service selector step form
11. dark mode

## 6. Design tokens: keep or change

The template's tokens are in `:root` under `<style data-8b-part="tokens">` (`it-support-website-template/index.html` line 771). Contrast ratios below were calculated (WCAG 2.x formula).

### Colours

| Template token | Template value and use | New value | Why |
|---|---|---|---|
| `--color-2` primary / ink | `#24262c`: text, filled buttons, dark blocks, footer | **`#1e1d28`** (brand dark) | Brand colour. 15.8:1 on `#f3faff`. |
| `--color-1` surface | `#e3e3e7`: page ground, fields | **`#f3faff`** (brand tint) | Brand colour. The cool-blue tint keeps the template's calm, pale ground. |
| `--color-3` surface-card | `#f2f2f5`: cards, form, light buttons on dark | **`#ffffff`** | Needs to stand off the new ground. |
| `--color-4` secondary text | `#595b63` | **Keep** | 6.43:1 on `#f3faff`, 6.77:1 on white. |
| `--color-5` the single accent | `#ca350d` orange: focus ring, button dot, plus marks, slider, contact arc | **Split by ground:** `#085c99` on light grounds, `#0d99ff` on dark blocks | `#0d99ff` reaches only 2.34:1 on `#e3e3e7` and 2.99:1 on white, below the 3:1 that focus rings and UI marks need. `#085c99` is 6.64:1 on `#f3faff`. `#0d99ff` is 5.56:1 on `#1e1d28`. Same single-accent rule, in brand blue. |
| Button with blue fill (new) | n/a | Fill `#0d99ff` with **`#1e1d28` text** (5.56:1), or fill `#085c99` with white text (7.0:1) | White on `#0d99ff` is 2.99:1 and fails for button text. |
| `--color-6` neutral hairlines | `#c2c3ca` | **Keep for hairlines.** Use `#81838b` for **form field borders**. | `#c2c3ca` on the ground is 1.67:1. That's fine for decorative rules, but field borders need 3:1 (WCAG 1.4.11). `#81838b` gives 3.59:1. The template ships `#c2c3ca` field borders, which also fail on its own grey. |
| `--color-7` muted on dark | `#a7a9b1` | **Keep** | 7.1:1 on `#1e1d28`. |
| `--color-8` | `#81838b`, unused in the markup | Repurpose as the field border (above) | |
| Audit's accent red `#ff4c3b` | n/a | **Errors and validation only** | Keeps the one-accent rule. |
| Dark mode (new) | n/a | Ground `#1e1d28`, cards a lighter step of it, text `#f3faff`, accent `#0d99ff` | The live site has dark mode. The template has none, so it is a new token set. |

### Typography

| Template | Change |
|---|---|
| Asta Sans only, weights 400/500/600. Headings regular weight, sentence case, tracking −0.035em / −0.03em. Sizes 62→32px (h1/h2) and 46→26px (item titles), body 16/1.5, labels 13px. | **Recommended: Poppins as the single family** (brand continuity, OFL, self-hosted with `next/font`), keeping the template's scale, weights and tracking. Poppins is wider than Asta Sans, so check heading clamps at 375 and 1440 px during build. **Alternative:** keep Asta Sans for a fresher look. The user should decide this (see §8). |

### Spacing, shape and motion

| Token | Value | Decision |
|---|---|---|
| `--space-1` side gutter | `clamp(16px, 3.4vw, 56px)` | Keep |
| Section padding | 12svh–20svh | Keep |
| `--radius-1` / `--radius-2` | 14px cards / 999px pills | Keep |
| Field and menu radius | 10px | Keep |
| `--card-cut` / `--sec-cut` | 26px (40px for big cards, 18px/16px on phones) / 96px (44px on phones) | Keep. The clipped upper-left corner echoes the angular "X" in the logo. |
| Max width | none (full width; leads capped at 21em) | Keep for marketing blocks. Add a reading width (about 70ch) for the article layout. |
| Motion | Local copy: GSAP 3.13 + ScrollTrigger + Lenis 1.3.4 from jsDelivr. Upstream `index.html`: CSS scroll-driven animations plus an inline motion kit, no libraries. | **Port the upstream CSS approach** (§10). Scene CSS goes into the stylesheet. The motion gate and the small measure script go into one client component, and all content renders on the server. Keep the reduced-motion gate and the per-scene failure behaviour. No bouncy easing (`DESIGN.md`, Do's and Don'ts). |

## 7. License notes

| Item | License | Commercial client use | Action |
|---|---|---|---|
| Template code (`it-support-website-template/LICENSE`) | MIT, © 2026 8B | Yes | Keep the MIT notice in the repo (for example in `THIRD_PARTY_NOTICES` or alongside the ported code). `AGENTS.md` asks us to keep the header comment, `<meta name="generator">` and the "Design: 8B" footer link "unless the site owner asks to remove it". MIT itself only requires the copyright notice to stay with the code, so the visible footer credit is the user's call (see §8). |
| Photos (`CREDITS.md`: 10 Unsplash images, authors unknown) | Unsplash License | Yes, but **we won't ship them**: offices and team photos get replaced with real ePhoenix and client images in Supabase Storage. | Remove all `images.unsplash.com` URLs. |
| Font Asta Sans (if kept) / Poppins | SIL OFL 1.1 | Yes | Self-host through `next/font`. |
| GSAP 3.13 (GSAP build only: the local copy and upstream `index.gsap.html`) | GreenSock "standard no charge" license (`https://gsap.com/standard-license`) | Yes for a company website. The license restricts use in tools that compete with Webflow's visual builder. An admin panel that edits one company's own site isn't that, but the team lead should confirm with the user if the admin is ever offered as a product to other clients. | **Doesn't apply if we port the upstream native build**, which uses no GSAP or Lenis. |
| Lenis 1.3.4 (GSAP build only) | MIT | Yes | Doesn't apply to the native build. |
| Runner-up `design-studio-website-template` | MIT. `index.html` uses no library. Its 26 Unsplash photos are credited by author in its `CREDITS.md`. | Yes | Same as above |

## 8. Points for the team lead to raise with the user

1. **Font:** Poppins (brand continuity, recommended) or the template's Asta Sans.
2. **"Design: 8B" footer credit:** keep it or remove it. MIT doesn't require a visible credit; the template's `AGENTS.md` asks us to keep it unless the owner says otherwise.
3. **`#plans` pricing calculator:** show public per-developer pricing on Hire Dedicated Teams, or drop the section.
4. **Dark mode:** keep it as on the live site. It's new design work in either template.

## 9. Files read

- **Catalogue:** `<templates>/build_index.py`, plus the folder listing of `<templates>/`.
- **Pick:** `<templates>/it-support-website-template/{index.html,DESIGN.md,AGENTS.md,README.md,CREDITS.md,LICENSE}`
- **Runner-up:** `<templates>/design-studio-website-template/{index.html,DESIGN.md,AGENTS.md,CREDITS.md,LICENSE}`
- **Rest of the shortlist** (`index.html`, `DESIGN.md`, `AGENTS.md`, `CREDITS.md`, `LICENSE` each): `smart-home-website-template`, `coding-school-website-template`, `marketing-agency-website-template`, `app-landing-page-template`, `creative-agency-website-template`, `saas-landing-page-template`.
- **Upstream it-support** (downloaded 2026-11-11 into the session scratchpad only, read and parsed, never run): `index.html`, `index.gsap.html`, `AGENTS.md`, `README.md`, `CREDITS.md` and `LICENSE` from `https://raw.githubusercontent.com/8bsite/it-support-website-template/main/`, plus `DESIGN.md` from `https://8b.com/templates/quiet-systems/DESIGN.md`. Commit history from the GitHub API.
- **Business input:**
  - `https://ephoenixsolutions.com` (home HTML, compiled CSS for colour and font tokens, the logo image)
  - `/home/dhvanil/ephoenix/website/docs/analysis/current-site-audit.md` (§1–§4)

## 10. Upstream vs local copy

Checked 2026-11-11. Upstream is `github.com/8bsite/it-support-website-template` at commit `73ee4790` (2026-11-08): "Native build: index.html runs on CSS scroll-driven animations with no libraries; the GSAP build moves to index.gsap.html". The local copy matches the previous commit, `7ed2845a` (2026-10-30).

### What changed

| Area | Local copy (`<templates>/it-support-website-template/index.html`) | Upstream `index.html` (native build) | Evidence |
|---|---|---|---|
| Relationship | The GSAP build | A new main file. The GSAP build moved to `index.gsap.html` | Upstream `index.gsap.html` is **identical** to the local `index.html`, apart from one added header-comment line and CRLF→LF line endings (`diff --strip-trailing-cr` is empty after removing that line). |
| Motion | GSAP 3.13 + ScrollTrigger + Lenis 1.3.4 from jsDelivr (3 external scripts) | **No external scripts.** CSS scroll-driven animations (`animation-timeline` used 14 times) plus an inline `motion-kit` (about 4.9 KB). A `motion-gate` script in the head sets `data-8b-live` only when the browser supports `animation-timeline` **and** the visitor hasn't asked for reduced motion. Every scene rule is scoped to `[data-8b-live]`. | Parsed `<script src>` (none) and the `data-8b-part` blocks. Gate at upstream line 1322. |
| Firefox | Full motion | No scroll motion: "the page shows its finished layout with ordinary scrolling and the team as a plain grid". The heading load-in still plays. | Upstream `README.md` line 70 and `AGENTS.md`, Known limits |
| Sections and copy | 10 sections plus nav and footer | **Same** section ids, same visible text, same image count (10) | Diffed the section-id lists and the visible text of both files. The only differences were attribute fragments my text parser picked up. |
| Design tokens | `<style data-8b-part="tokens">`, line 771 | **Identical** (line 772) | `diff` of the two token blocks |
| Groups fixed to a count | None marked. Only the 5 team `:nth-child` grid-row rules. | **4 groups marked `data-8b-fixed`:** services list `.inv-list` = 8, phone facts `.line-facts` = 3, security layers `.sec-list` = 5, team `.team-list` = 5 | `grep data-8b-fixed`, upstream lines 1367, 1386, 1435, 1513 |
| Team of 5 | Count-agnostic GSAP scene, except the 5 grid-row rules | **Fixed at five** (`AGENTS.md`: "The team holds exactly five people"). The grid-row rules (upstream lines 1280–1284) plus one named view timeline per person, `--team-t1`…`--team-t4`, written per `:nth-of-type(2…5)` (lines 1289–1297) | Upstream `index.html`, `AGENTS.md` "Keep" |
| Accessibility | Skip link, 41 `aria-*`, `aria-labelledby` per section, 5 native `<details>` | **Same** markup. Reduced motion is better: the gate turns off every scroll scene and the smooth wheel at once. The nav hide-on-scroll and hover effects still run in both builds. | Parser counts, `AGENTS.md` Known limits |
| Weight | 134 KB HTML + 3 CDN libraries, 14.6 KB inline JS | 139 KB HTML, 9.7 KB inline JS, no libraries | Measured file and inline-script sizes |
| Licence and credits | MIT. 10 Unsplash photos. Asta Sans (OFL). GSAP and Lenis listed. | **Same** `LICENSE` (byte-identical), same 10 photos. `CREDITS.md` now says "`index.html` uses none" for libraries. GSAP and Lenis apply only to `index.gsap.html`. | `diff` of `LICENSE` and `CREDITS.md` |

### What each fixed count really depends on (and how a port lifts it)

None of the four locks comes from the layout or the content. Each is a per-item CSS value written by position. A React port renders each value from the item's index, so the admin can use any count:

| Group | Why upstream fixes the count | How the port generates it |
|---|---|---|
| `.inv-list` (8) | Each row has a hand-set inline `--inventory-shift` (`.18`, `-.08`, `.3`, …; upstream lines 1368–1375) for its slide-in offset | Repeat that 8-value sequence by `index % 8` as the inline style. The local GSAP build already does exactly this (`shifts[i % shifts.length]` in `scene:inventory`, local line 1680). |
| `.line-facts` (3) | `grid-template-columns: repeat(3, …)` (line 974) | `repeat(auto-fit, minmax(16rem, 1fr))`, or a column count from the item count. |
| `.sec-list` (5) | The rise timing uses `var(--i)` with a divisor tuned for five rows (`calc((.1 + .04 * var(--i)) / 1.06)`) | Emit `--i` and `--n` per item, and divide by a value derived from `--n`. |
| `.team-list` (5) | `grid-row` per `:nth-child(1…5)` and timeline names `--team-t1…t4` per `:nth-of-type(2…5)` | Per person, set inline `grid-row`, `view-timeline-name: --team-t{i}` on `.person-text` and `animation-timeline: --team-t{i}` on `.person-frame`. The first person stays static, as upstream. |

### Effect on the scores

| Build | a | b | c | d | e | Total | Change and reason |
|---|---|---|---|---|---|---|---|
| Local copy / upstream `index.gsap.html` (GSAP) | 4 | 4 | 5 | 4 | 5 | 22 | Unchanged |
| Upstream `index.html` (native CSS) | 4 | 4 | **4** | **5** | 5 | 22 | **c −1:** four groups now need per-index generation (above), including the team of 5. **d +1:** no third-party JS, scroll motion runs as CSS animation, reduced motion fully gated, and Firefox gets a complete static page instead of breaking. **e** stays at 5, and the GSAP licence condition no longer applies. |

Pick and runner-up are **unchanged**. The runner-up `design-studio-website-template` already used this same native approach. Its c score of 2 stays: on top of per-index locks, it needs its hero next to its statement section and has one-word display headings sized by character count.

### Recommendation: port the upstream native build

**Port the upstream native `index.html`.** Keep the GSAP build only as a behaviour reference.

1. **The same work for us.** Markup, copy, section ids and tokens are identical, so §5 and §6 stand as written. The four count locks are mechanical per-index values (table above), not a redesign.
2. **Fits Next.js better.**
   - Content renders on the server.
   - Motion is plain CSS in the stylesheet plus one small client component (gate and measure script). No GSAP/Lenis client bundles and no `useGSAP` lifecycles per section.
   - No library scroll hijacking. The kit smooths only the mouse wheel on fine pointers, and touch scrolls natively.
3. **No licence caveat.** It removes the GSAP "standard no charge" condition from §7 entirely.
4. **Upstream maintains it** as the main file.

**Trade-off to accept:** in Firefox (and with reduced motion) there's no scroll motion, only the finished static layout. If the user wants identical motion in Firefox, port the GSAP build instead. It is count-agnostic out of the box, and only the 5 team grid-row rules need generating.

### The hero (`#inventory`): did upstream change it?

**No.** For heni's hero work (`docs/analysis/hero-options.md`): the hero is the same design in both builds. Only how its motion is wired changed.

| Part | Local copy | Upstream native | Same? |
|---|---|---|---|
| Markup and copy | `.inv-head` (h1 "If it plugs in, it is ours to look after.", lead, `.inv-cta` with the "Book a free audit" pill and "See the offices we look after" link), then `.inv-list` with 8 ruled service rows (local lines 1257–1275) | The same elements, classes and text. The only additions are `data-8b-items` / `data-8b-fixed="8"` on the list and an inline `--inventory-shift` on each row. | Yes |
| Layout CSS | `.inv-head` is a 2-column grid (heading `1fr`, lead `21em`), the CTA sits in column 2, and it stacks at 760 px (local lines 939–950, 1211–1213) | Identical rules. The CTA rules moved into the `section:inventory` style block. | Yes |
| Load-in | The head slides in 48 px from the right while a clip opens from the left, 1 s, staggered .16 s / .22 s (`rw-settle`, local line 1216) | The same values. The keyframe was renamed `inventory-settle` (upstream line 955). It still plays in Firefox and stops with reduced motion. | Yes |
| Rows below the fold | GSAP: each row slides in from `innerWidth × shift` and fades from .25 while its hairline draws, scrubbed to scroll (local lines 1676–1695) | CSS view timeline per row, with the same shift sequence, the same .25→1 opacity and the same hairline draw. Reach is 100vw, or 60vw at 760 px and below (`scene:inventory`). | Yes (same behaviour) |
| Image or visual | None. The hero is text and rules only. | None | Yes |

So upstream offers no alternative hero. A replacement has to come from another template or be designed new, which is heni's task. Whatever replaces it should keep the `#inventory` service rows as a separate "service highlights" block, because §5 maps them to home section 4.
