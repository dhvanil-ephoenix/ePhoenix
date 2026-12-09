# Hero options for the new ePhoenix home page

Written 2026-11-11 by heni (Task 2 from the team lead). Read-only analysis: no template file was changed, and nothing was installed, run or opened in a browser. Scores come from the code, `DESIGN.md`, `AGENTS.md`, `README.md` and `CREDITS.md`.

**Recommendation: `print-shop-website-template` `#opening`**, the "proof" hero with service tabs. The runner-up is **`lighting-store-website-template` `#opening`**, the dark hero with hairline rules, a glowing photo and a row of service columns.

---

## 1. How I scanned

1. **All 105 heroes, by code.** A read-only script found the first content section of every `index.html` (the section that holds the `<h1>`). For each one it recorded:
   - the section id and line range,
   - the number of `img`, `video`, `svg`, `canvas` and `li` elements,
   - the h1 text,
   - whether the file loads GSAP from a CDN or uses the native CSS build (`data-8b-part="motion-gate"`),
   - whether it uses `requestAnimationFrame`, `getContext(` or WebGL.

   Results:
   - No template uses `<canvas>` or WebGL in its hero.
   - 75 templates are native CSS builds and 31 load GSAP. The it-support local copy is one of the GSAP ones; its upstream build is native, as `template-selection.md` §10 explains.
   - Most `requestAnimationFrame` hits are inside the GSAP or motion-kit runtime, not in a hero loop.
2. **All 105 heroes, by what the visitor sees.** I read the first-screen bullet in every `README.md` ("Sections and motion"), which describes the layout and motion in plain English, and the `**[Live demo]**` link next to it.
3. **Filter.** I dropped heroes that are about a place or a consumer product with no services story (food, venues, salons, retail), heroes made of hand-split words or letters (one `<span>` per line or letter cannot come from an admin text field), and heroes that pin the page for 2–3 screens. 13 heroes were left. I read their HTML, section CSS, scene CSS, scripts and credits:
   - app-landing-page, saas-landing-page, product-landing-page, fitness-app-landing-page
   - print-shop, lighting-store, planetarium, home-renovation
   - accounting-firm, mortgage-broker, coding-school, design-studio, motion-design-studio
4. **Score.** Each criterion is scored 1–5, as in the brief: **a** visual impact for a tech/AI brand, **b** fit with it-support's language, **c** admin-editable, **d** performance and accessibility, **e** licence.

Dropped after reading the code:
- **saas-landing `#noise`:** "18 signal chips turn into one sentence" is a strong idea for AI, but there are exactly 18 chips with scatter positions written per chip, and the section is pinned for 300svh.
- **product-landing `#hero`:** an eleven-key product drawn in CSS, so there is no media slot.
- **coding-school `#hero`:** colour planes and an employer row, but GSAP-driven, with an off-brand palette.
- **design-studio `#hero`:** the one-word "Hello" must sit directly above the next section.
- **accounting-firm `#opening`:** the headline is hand-broken into line spans, and there are exactly 4 photo tiles (`data-8b-fixed="4"`).
- **home-renovation `#opening`:** a duotone photo and drawn floor plan. The plan is hard-coded SVG paths, and a light beam loops forever.
- **mortgage-broker, motion-design-studio:** calm, but low impact, and both are GSAP builds.

---

## 2. Shortlist (5)

Paths are under `<templates>/`. Line numbers refer to that folder's `index.html`.

| # | Hero | a | b | c | d | e | Total /25 |
|---|---|---|---|---|---|---|---|
| 1 | print-shop `#opening` (tabs + proof frame) | 4 | 4 | **5** | **5** | 5 | **23** |
| 2 | lighting-store `#opening` (dark, hairlines, glow, service columns) | **5** | 4 | 4 | 4 | 5 | **22** |
| 3 | planetarium `#opening` (ring and orbiting dot) | 4 | 4 | 2 | 4 | 5 | 19 |
| 4 | fitness-app-landing-page `#curve` (bar chart draws itself) | 3 | 3 | 3 | **5** | 5 | 19 |
| 5 | app-landing-page `#hero` (full-bleed photo, chips ride arcs) | **5** | 2 | 3 | 3 | 5 | 18 |

### 2.1 print-shop-website-template, `#opening`

- **Code:**
  - HTML: lines 649–713.
  - CSS: `section:opening` lines 188–317, plus `rework-first-screen` lines 600–622, which hold the live first-screen layout and the load motion.
  - JS: `section-script:opening` lines 1013–1038 (the tab switcher, 25 lines, plain JS).
  - The file loads GSAP for other sections, but **the hero uses none of it**. Its motion is CSS keyframes inside `prefers-reduced-motion: no-preference`.
- **What the visitor sees:** on the left, the h1, a lead and one button. On the right, a framed 3:2 photo with a row of tabs above it ("Posters, Flyers, Zines, Cards") and a ruled row of four specs plus a note and button below it. On load, the text rises in and a paper layer and three ink layers wipe off the photo in turn, like a print proof appearing. Clicking a tab, or pressing ←/→, swaps the photo and the spec panel. Nothing loops.
- **Scores:**
  - **a4:** a strong, informative visual, and the tabs fit "AI / Software / Cloud / Marketing" directly.
  - **b4:** a ruled, gridded layout that matches it-support's hairlines. Its 1.5px black borders and multi-colour inks must be restyled.
  - **c5:** every word is in HTML, and the tabs are a list of label, image, specs, note and CTA. The fixed counts are only CSS and easy to lift (see §3).
  - **d5:**
    - Proper ARIA `tablist`/`tab`/`tabpanel` with `aria-selected`, roving `tabindex` and arrow keys.
    - One-shot CSS motion, gated on reduced motion. No loops, no rAF.
    - `AGENTS.md` "Known limits": without JS only the first tab shows. This is acceptable because its content is complete.
    - One fault to fix: the first photo has `loading="lazy"` (line 666), which hurts LCP.
  - **e5:** MIT. Unsplash photos, Reddit Sans (OFL). Hero needs no library.
- **Preview:**
  - Local: file://<templates>/print-shop-website-template/index.html
  - Demo (README): https://8bsite.github.io/print-shop-website-template/
  - Template page on 8b.com: https://8b.com/templates/shortrun/

### 2.2 lighting-store-website-template, `#opening`

- **Code:**
  - HTML: lines 714–744.
  - CSS: `section:opening` lines 162–272; the live first screen is the `.op-night` rules, lines 194–207 and 231–271.
  - Scene CSS: lines 525–530.
  - No hero script. Native build: `index.html` uses no library, and the GSAP version is a separate `index.gsap.html`.
- **What the visitor sees:** a dark full screen split by two thin vertical hairlines. A large headline spans two columns next to a portrait photo that sits in a soft glow. A button sits under the headline, and a row of three service columns (title, line, link) runs along the bottom. On load, the hairlines draw down, the headline lifts out of a clip, the photo opens from below and the three columns rise in turn. The glow behind the photo drifts slowly.
- **Scores:**
  - **a5:** the most striking of the five, and a dark ground with a blue glow reads as "tech" immediately.
  - **b4:** its hairlines, column grid and quiet type are it-support's own language. It matches it-support's dark blocks (phone line, security panel), but it is a dark first screen on a light site.
  - **c4:** text is in HTML. The list is `data-8b-fixed="3"` on a `34fr 38fr 28fr` subgrid, and the stagger is `:nth-child(2..3)`; both are easy to generate.
  - **d4:**
    - The headline, photo and list animate once.
    - But the glow (`op-drift`, 7s, `infinite`, line 527) **never pauses**. The pause rule targets `.op-day`, which is no longer in the markup (line 246).
    - It is transform-only, so cheap, but it is an always-running loop. Port with an IntersectionObserver pause or a static glow.
    - The image has `fetchpriority="high"`.
  - **e5:** MIT. Unsplash, Geist (OFL), no library.
- **Preview:**
  - Local: file://<templates>/lighting-store-website-template/index.html
  - Demo (README): https://8bsite.github.io/lighting-store-website-template/
  - Template page on 8b.com: https://8b.com/templates/glim/

### 2.3 planetarium-website-template, `#opening`

- **Code:**
  - HTML: lines 678–701.
  - CSS: `section:opening` lines 210–333, and `rework-first-screen` lines 625–638.
  - JS: lines 1062–1068 (an IntersectionObserver that pauses the loops off screen).
  - A GSAP build, but the hero motion shown is CSS (lines 292–308).
- **What the visitor sees:** a night-blue screen with a thin ring, faint rays and a small glowing dot orbiting the ring, behind one large centred statement, a paragraph and two actions. The statement rises in on load. The dot circles every 42 s and two glows drift; both pause when the hero leaves the screen.
- **Scores:**
  - **a4:** an "orbit/network" feel that suits AI and cloud.
  - **b4:** it echoes it-support's own `#contact` ring with its rotating radius and accent arc.
  - **c2:** there is **no media slot and no item list**. It is all decoration.
  - **d4:** CSS loops paused off screen. The ring is a large blurred layer.
  - **e5:** MIT, Geist, Unsplash (no photo is used in this hero).
- **Preview:**
  - Local: file://<templates>/planetarium-website-template/index.html
  - Demo (README): https://8bsite.github.io/planetarium-website-template/
  - Template page on 8b.com: https://8b.com/templates/zenith/

### 2.4 fitness-app-landing-page-template, `#curve`

- **Code:**
  - HTML: lines 679–705.
  - CSS: `section:curve` lines 270–310, and scene CSS lines 552–566.
  - No script. Native build.
- **What the visitor sees:** the h1, a lead, three labelled cue pills and a button, beside a seven-bar chart with a line over the bar tops. On load the bars start grey and level, then grow or shrink to their values one after another and take their colour, and the line draws itself (768 px and up). Nothing loops.
- **Scores:**
  - **a3:** a data visual suits "results", but it would repeat the counters directly below.
  - **b3:** pills and multi-colour bars need restyling.
  - **c3:** `data-8b-fixed="7"` days, and the SVG `polyline` points are hard-coded (line 701). Bar heights are inline `--cv-h` values that would need to be generated.
  - **d5:** pure CSS, one-shot, reduced-motion gated, with a text figcaption.
  - **e5:** MIT, Geist and TikTok Sans (OFL).
- **Preview:**
  - Local: file://<templates>/fitness-app-landing-page-template/index.html
  - Demo (README): https://8bsite.github.io/fitness-app-landing-page-template/
  - Template page on 8b.com: https://8b.com/templates/kurvo/

### 2.5 app-landing-page-template, `#hero`

- **Code:**
  - HTML: lines 847–882.
  - CSS: `section:hero` lines 181–243, and scene CSS lines 575–596.
  - JS: lines 1244–1250 (pause off screen). Native build.
- **What the visitor sees:** a full-bleed photo that fades in from the left, under a dark shade. The headline, lead, three proof ticks and two actions sit on the left. Three caption chips ride slowly along two curved lines across the photo, and dashes flow along the lines. On scroll, the photo zooms slightly and the copy lifts away.
- **Scores:**
  - **a5:** the most "product launch" feel.
  - **b2:** a masked full-bleed photo, pill chips and animated wave bars are not it-support's language.
  - **c3:** exactly 3 chips, each with its own hand-tuned `offset-path` and timing (lines 197–199, 216–219, 237–239). Chip 2 shows only from 90rem up.
  - **d3:**
    - Two `infinite` loops (`hero-flow` and `hero-ride`, which animates `offset-distance`) run all the time while the hero is on screen. `offset-distance` is not compositor-only.
    - The photo has `fetchpriority="high"`.
    - The chips are `aria-hidden`.
  - **e5:** MIT, Host Grotesk (OFL), Unsplash. The hero photo is credited to a named author (`CREDITS.md`).
- **Preview:**
  - Local: file://<templates>/app-landing-page-template/index.html
  - Demo (README): https://8bsite.github.io/app-landing-page-template/
  - Template page on 8b.com: https://8b.com/templates/linea/

---

## 3. Recommendation: print-shop `#opening`, adapted

**Why:**
- It is the only shortlisted hero that is visual **and** informative. The first screen shows what ePhoenix does, one service area per tab, with a real picture and hard facts.
- B2B buyers can switch tabs and compare. "Engineers, not salespeople" comes across as specs rather than slogans.
- It has the best accessibility (a real tab pattern) and the lightest motion: CSS only, plays once, no loops.
- Its ruled grid is already close to it-support's hairlines.

### What it looks like on ePhoenix
On the left is the h1 (for example, "Empowering your digital journey: *where innovation meets excellence*", with the second part in brand blue), the subline and two CTAs. On the right are tabs, for example *AI & GenAI · Software · Cloud & DevOps · Digital marketing*. Each tab shows a photo or short muted video, a ruled row of facts such as "Stack: …", "Typical start: 2 weeks", "Engagement: …" and "Proof: …", a one-line note and a link ("Explore AI services →").

### Keep as is
- The two-column grid: `.op-body` `5fr / 7fr` (line 227 area), with the head and job blocks.
- The ARIA tab pattern and its 25-line switcher (lines 1013–1038). Add Home/End keys.
- The proof frame (3:2), the spec `<dl>` row, the note-and-CTA row, and the panel `hidden` toggling.
- The load motion: the head rises (`op-up`), then the paper and ink layers wipe off the photo (`rw-paper` / `rw-ink`, lines 612–622). It is gated on reduced motion and plays once.

### Restyle to it-support tokens
- **Lines:** every `1.5px solid var(--color-2)` border becomes a **1px `var(--color-6)` hairline**. Add it-support's left vertical hairline (`#inventory::before`, it-support line 938) to the hero.
- **Fonts:** Reddit Sans becomes **Poppins**. Use it-support's type scale classes (`m-text-3` h1, `m-text` lead).
- **Colours:** the multi-colour palette (yellow, coral, violet, lime) becomes **one accent**: `#085c99` on light, `#0d99ff` on dark.
  - The active tab gets the `--color-3` surface with a 2px accent underline. Drop the per-tab `:nth-child` ink colours (lines 32–36).
  - The three ink layers become three tints of the brand blue (`color-mix`) wiping off in turn, so the "reveal" stays.
- **Buttons:** use it-support's `.m-btn` (with its dot) and `.m-link`. Drop the black `.op-square` before the h1 (line 654).
- **Highlighted phrase:** `<mark class="hl">` styled as accent-coloured text, with no background.
- **Dark mode:** the same tokens, swapped under `[data-theme=dark]`.

### Lift the fixed counts (so admins can add or remove items)
- `.op-tabs { grid-template-columns: minmax(0,.55fr) repeat(4, …) }` becomes `grid-auto-flow: column; grid-auto-columns: minmax(max-content, 1fr)`, with horizontal scroll (`overflow-x: auto`, scroll-snap) on phones.
  - The first cell is a non-button label ("Jobs"). It becomes the optional `tabs_label`, or is dropped (and kept as the `aria-label`).
- `.op-specs { repeat(4, …) }` becomes `repeat(auto-fit, minmax(9rem, 1fr))`, so 1–6 facts all fit.
- No other `:nth-*` rules in the hero depend on the number of items.

### Performance fixes
- First tab image: `loading="eager"`, `fetchpriority="high"` and a `srcset` (`next/image` with `priority`). Leave the other tabs lazy. As served, all four are `loading="lazy"`.
- An optional video per tab is a muted, `playsinline` poster image with no autoplay when reduced motion is on, and it loads only when its tab is selected.
- No loops at all. The original `op-feed` and `op-print` infinite loops belonged to the old first screen (`.op-s1`, lines 295–297), which no longer exists in the markup. Do not port them.

### Admin fields (one `home.hero` block in the Mahesh field engine)

| Field | Type | Notes |
|---|---|---|
| `eyebrow` | text | optional |
| `title` | text, required | the full headline |
| `highlight` | text | optional phrase inside `title`, rendered in the accent colour; matched by exact substring, ignored if not found |
| `body` | textarea | subline |
| `cta_primary` | group {label, href} | required |
| `cta_secondary` | group {label, href} | optional |
| `tabs_label` | text | visible label or `aria-label` of the tablist, e.g. "What we build" |
| `tabs` | list (1–n) of {`label` text; `media` image or video {url, alt}; `facts` list of {term, value}; `note` text; `cta` {label, href}} | one tab is allowed: the tab row is then hidden and only the panel shows |

If `tabs` is empty, the right column shows only `media` (a single image or video), so the block still has a visual.

### Under the hero
1. **Client logo strip** ("Trusted by teams around the world").
   - Directly below, as a full-width ruled band: a hairline top and bottom, with logos in a wrapping grid (`repeat(auto-fill, minmax(8rem, 1fr))`), greyscale that turns to colour on hover.
   - **No infinite marquee loop.** On phones it becomes a horizontal scroll-snap row.
   - Admin: a list of {logo, name (alt), url}.
2. **Counters** ("Why choose ePhoenix").
   - A row of cells divided by vertical hairlines, like it-support's three phone-line facts. Each cell is a large number in `m-text-3` with a label.
   - **Render the final values in the HTML.** The live site shows `0+` until JS runs.
   - Count up once with an IntersectionObserver, or with CSS `@property` and `counter()`, and only when motion is allowed.
   - Admin: a list of {value, suffix, label}.
3. The it-support **8 service rows** (`#inventory .inv-list`) follow as their own "service highlights" block, as the team lead asked.

## 4. Runner-up: lighting-store `#opening`, adapted

Choose this one if the user wants the strongest single image over interactivity.

- **Keep:**
  - the dark first screen;
  - the two vertical hairlines that draw down (`op-rule`);
  - the headline spanning columns 2–3;
  - the photo with its glow pool;
  - the row of service columns on a subgrid;
  - the one-shot lift and open load motion (lines 262–270).
- **Restyle:**
  - The ground becomes `#1e1d28` (ePhoenix dark) and the glow becomes brand blue `#0d99ff` (it is a radial gradient on `--color-4`).
  - Geist becomes Poppins, and the buttons become it-support's `.m-btn`.
  - Hairlines become `var(--color-6)` at reduced opacity, as now.
- **Fix:**
  - Pause the glow loop off screen with an IntersectionObserver (the shipped pause targets the removed `.op-day`), or make it static.
  - Replace `data-8b-fixed="3"` and the `34fr 38fr 28fr` subgrid with columns generated from the item count (2–4).
  - Generate the stagger from the index (`--i`).
- **Admin fields:** `title`, `highlight`, `body` (the shipped hero has no lead, so add one under the title), `cta_primary`, `cta_secondary`, `media` (image or video), and `items` list {title, text, link}.
- **Note:** a dark hero followed by a light logo strip gives a clear edge. The counters can sit on the light ground.

---

## 5. Licence notes

- **Templates:** all are MIT, © 2026 8B (`LICENSE` in each folder). Keep the licence notice in the repo, for example as `/licenses/8b-templates.txt`. Each template's `AGENTS.md` asks to keep the "Design: 8B" footer link unless the site owner removes it. That is a request, not an MIT condition, so the user decides.
- **Photos:** all are from Unsplash, under the Unsplash License: free for commercial use and outside the MIT licence (`CREDITS.md` in each folder). Most credits list the author as "(unknown)". ePhoenix should use its own or licensed imagery in the hero anyway, since template photos of posters or lamps would not fit.
- **Fonts:** Reddit Sans, Geist, Host Grotesk and TikTok Sans are all SIL OFL 1.1. We replace them with **Poppins**, which is also OFL, so no font licence carries over.
- **Libraries:** the recommended hero and the runner-up need **none**. print-shop's file loads GSAP 3.13 (GreenSock standard no-charge licence) and Lenis (MIT) for other sections only. The port drops both, in line with the native CSS build of it-support.
