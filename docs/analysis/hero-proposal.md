# Hero proposal: a new first screen for the it-support-based ePhoenix site

> **Final decision (2026-11-11)**
> - **Hero:** the user chose **option B, app-landing-page `#hero`** (8B "Linea", https://8b.com/templates/linea/demo.html), **not** the planetarium hero recommended below.
> - **Base:** stays `it-support-website-template`, upstream native build (`template-selection.md` §10).
> - **Adaptation plan:** **§5**, which now includes the exact source lines, the build to port, mobile behaviour and reduced-motion behaviour.
>
> The rest of this document (the analysis, scores and the planetarium plan in §4) is kept unchanged as the record of the options.

Written 2026-11-11 by ephoenix (Task 4 from the team lead). This is a read-only analysis. No template file was changed, and nothing was installed, built or opened in a browser. It is independent of `hero-options.md`, which I didn't read.

**Recommendation:** port the **planetarium `#opening`** hero.
- It's a dark field with a thin glowing ring, soft light rays and a small light that orbits the ring, behind one large statement, a paragraph and two buttons.
- It is drawn entirely in CSS, needs no stock photo, and repeats the thin ring and accent arc that it-support already uses in its contact section. The site opens and closes on the same motif.

**Runner-up:** **app-landing-page `#hero`**, a full-bleed photo with short messages riding curved lines across it. Choose it if the user wants people or a photo on the first screen and a concrete "AI at work" story.

## Contents
1. [How the heroes were found](#1-how-the-heroes-were-found)
2. [The shortlist: what you see, how it moves, preview links](#2-the-shortlist-what-you-see-how-it-moves-preview-links)
3. [Scores](#3-scores)
4. [Recommendation: planetarium `#opening`](#4-recommendation-planetarium-opening)
5. [Runner-up: app-landing-page `#hero`](#5-runner-up-app-landing-page-hero)
6. [What sits below the hero on the home page](#6-what-sits-below-the-hero-on-the-home-page)
7. [Licence](#7-licence)
8. [Files read](#8-files-read)

## 1. How the heroes were found

- **Scanned the first screen of all 105 templates.**
  - For each `index.html` I took the first `<section>` inside `<main>` (navigation sits in `<header>`, so it's skipped).
  - From each one I read its 8B comment (`<!-- id: first screen: … -->`), its h1, and its line range.
  - I counted images, SVGs, canvases and fixed-count groups (`data-8b-fixed`).
- **Dropped the text-only heroes** with no visual, like it-support's own: for example electrician, nonprofit, speech-therapist, running-race and mortgage-broker.
- **Dropped the heroes tied to one product or name:**
  - product-landing-page: a drawn 11-key product panel.
  - creative-agency: a width-filling cut wordmark.
  - design-studio: the one word "Hello" with a round photo as its full stop.
  - community: a two-weight wordmark.
- **Dropped the heroes locked to a fixed number of items:**
  - saas-landing-page `#noise`: exactly 18 chips.
  - fitness-app-landing-page `#curve`: a 7-day chart.
  - accountant `#opening`: an 8-photo collage.
  - toy-store `#opening`: a 3×3 puzzle.
  - event `#opening`: 9 windows.
- **Checked the remaining candidates in the code:** the hero markup, its `section:` / `scene:` CSS and scripts (looking for `infinite` loops, `requestAnimationFrame`, `setInterval`, reduced-motion handling and the `data-8b-live` gate), the hero bullets in `DESIGN.md` → Motion, and the hero limits in `AGENTS.md`.
- **No hero on the shortlist uses `<canvas>`, WebGL, `requestAnimationFrame` or `setInterval`.** Each endless loop is a CSS animation, which the template's motion kit pauses when the section scrolls off screen.

## 2. The shortlist: what you see, how it moves, preview links

Line numbers refer to each template's local `index.html`. Each hero is the first screen at the top of its page.

### A. planetarium: `#opening` (local lines 678–701; upstream native build lines 817–840)

- **What you see:** a night-dark screen. A large thin ring hangs in the upper middle, soft light rays fan up from the bottom, and a small glowing dot sits on the ring. In front of it are one large statement (the h1), a short paragraph, a filled button and a text link. There are no photos: every layer is an empty `div` drawn with CSS gradients and borders.
- **How it moves:**
  - On load, the ring draws in, the statement rises, and the paragraph and buttons lift a beat later.
  - The dot circles the ring once every 42 seconds. That loop pauses when the hero is off screen and stops with reduced motion.
- **Preview:**
  - Local: `file://<templates>/planetarium-website-template/index.html`
  - Hosted: https://8b.com/templates/zenith/demo.html · https://8bsite.github.io/planetarium-website-template/

### B. app-landing-page: `#hero` (local lines 847–883)

- **What you see:** a full-bleed photo under a dark shade, with a large h1, a lead line, a short proof line with three items, a filled button and a link. Over the photo, two thin arcs carry small speech-bubble "chips" with short messages.
- **How it moves:**
  - On load, the copy rises 28px and the photo settles from 108% scale.
  - The arcs draw in, dashes flow along them (7-second loop) and the chips glide along the curves (8–11-second loops). These loops pause off screen.
  - Scrolling away, the photo zooms to 110% while the copy and the chips rise at different speeds.
- **Preview:**
  - Local: `file://<templates>/app-landing-page-template/index.html`
  - Hosted: https://8b.com/templates/linea/demo.html · https://8bsite.github.io/app-landing-page-template/

### C. home-renovation: `#opening` (local lines 858–896)

- **What you see:** a full-screen room photo tinted in a two-colour (duotone) blue, under a faint graph-paper grid. A paper "sheet" card lies over it with the h1, an intro, a small handwritten-style note, a button and a link, plus a small drawn floor plan. It reads like a blueprint.
- **How it moves:**
  - The photo fades in, the sheet drops in with a slight tilt, and the lines of the small plan draw one after another (CSS keyframes).
  - A pale shaft of light drifts back and forth across the photo.
- **Preview:**
  - Local: `file://<templates>/home-renovation-website-template/index.html`
  - Hosted: https://8b.com/templates/squarefoot/demo.html · https://8bsite.github.io/home-renovation-website-template/

### D. lighting-store: `#opening` (local lines 714–745)

- **What you see:** a dark ground with two vertical hairline rules, a thin ring and a soft glow dome. It has a large h1, one button that opens from an ellipse, and a photo set in a pool of warm light. Three service columns sit under it.
- **How it moves:**
  - On load the rules draw down, the heading lifts, the photo opens from below with a slight zoom, and the three columns lift in turn.
  - The pool of light behind the photo drifts on a 7-second loop.
- **Preview:**
  - Local: `file://<templates>/lighting-store-website-template/index.html`
  - Hosted: https://8b.com/templates/glim/demo.html · https://8bsite.github.io/lighting-store-website-template/

### E. smart-home: `#opening` (local lines 732–754)

- **What you see:** a deep indigo panel with the h1 written as one long statement, three short facts, a button and two photos.
- **How it moves:**
  - The statement, facts, button and photos rise in turn on load.
  - Three soft colour blobs drift slowly behind them and pause off screen.
- **Preview:**
  - Local: `file://<templates>/smart-home-website-template/index.html`
  - Hosted: https://8b.com/templates/kelvin-house/demo.html · https://8bsite.github.io/smart-home-website-template/

All hosted links are taken from each template's `links.demo` and `links.ghDemo` fields in `https://8b.com/templates/index.json`. The GitHub demo links also appear in each template's `README.md`.

## 3. Scores

Each criterion is scored 1 to 5 (5 is best). Total out of 25.
- **Brand and impact:** fit with an AI, software, cloud and digital-marketing B2B company, and visual impact.
- **it-support fit:** fit with it-support's design language (pale ground with dark blocks, 1px hairlines, a single accent, Poppins).
- **Admin-editable:** headline with a highlighted phrase, subline, 1–2 CTAs and a media slot, with no fixed counts and no text in JS.
- **Performance and accessibility:** motion done in CSS or a small script, no canvas, WebGL or always-running frame loop, a reduced-motion fallback, and mobile layout.
- **Licence:** whether we can use it commercially for a client.

| Hero | Brand and impact | it-support fit | Admin-editable | Performance and accessibility | Licence | Total |
|---|---|---|---|---|---|---|
| **A. planetarium `#opening`** | 4 | **5** | **5** | 4 | 5 | **23** |
| **B. app-landing-page `#hero`** | **5** | 3 | 4 | **5** | 5 | **22** |
| C. home-renovation `#opening` | 3 | 4 | 4 | 4 | 5 | 20 |
| D. lighting-store `#opening` | 3 | 4 | 3 | **5** | 5 | 20 |
| E. smart-home `#opening` | 3 | 3 | 4 | 4 | 5 | 19 |

**Why each scored as it did:**

- **A. planetarium**
  - *Brand:* the abstract ring, orbit and rays read as AI, cloud and connected systems without a stock photo. It stays fresh as ePhoenix's services change.
  - *Fit:* it is the same 1px ring and single accent as it-support's `#contact` ring and arc, and a dark block like it-support's `#line` and footer.
  - *Admin:* the hero has no `data-8b-fixed` groups. The text is a statement, a paragraph and two actions, all in HTML. The visual is decorative CSS, marked `aria-hidden`.
  - *Performance:* no image to load for the first paint and one 42-second CSS loop, paused off screen. Scored 4, not 5, because the local copy is the older GSAP build; the upstream native build (below) has no libraries.
- **B. app-landing-page**
  - *Brand:* messages gliding across a photo are the most concrete way to show "AI agents and automation working for you". The highest visual impact of the five.
  - *Fit:* a full-bleed dark photo and rounded speech bubbles move away from it-support's pale, ruled look.
  - *Admin:* the three chips each sit on a hand-tuned curve (CSS `offset-path`, `.hero__chip--1…3`), and chip 2 only shows from 1440 px wide (`AGENTS.md`, Known limits). That makes the chips a capped list of up to 3. The proof line accepts any count.
  - *Performance:* no libraries, CSS keyframes only, loops paused off screen, chips `aria-hidden`.
- **C. home-renovation:** the blueprint and graph-paper idea suits "engineering", but it needs a strong photo of ePhoenix's own. The duotone uses `mix-blend-mode` over a full-screen photo, and the drawn floor plan is a fixed SVG that would need a replacement.
- **D. lighting-store:** hairline rules and a ring fit well, but the three service columns sit on a three-column grid (`AGENTS.md`, Known limits), and the lamp-in-light concept is retail.
- **E. smart-home:** solid, but indigo with drifting blobs is a second visual language next to it-support, and it has the least visual impact for a tech firm.

## 4. Recommendation: planetarium `#opening`

### Which file to port

Port from the **upstream native build** of the planetarium template: `github.com/8bsite/planetarium-website-template`, `index.html`, `#opening` at lines 817–840. That keeps it consistent with porting it-support's native build (`template-selection.md` §10).

I checked it in my session scratchpad by parsing the files, without running them:
- The upstream `index.html` loads **no external scripts**. A `motion-gate` at line 775 turns motion on only with scroll-driven animation support and no reduced-motion setting.
- The `#opening` markup is **identical** to the local GSAP copy (ignoring `data-8b-*` attributes).
- It has **no** `data-8b-fixed` groups.
- Its loops are 2 in `section:opening` and 1 in `scene:opening`. It uses no `requestAnimationFrame`.

If the user chooses the GSAP build for the whole site instead, the local planetarium file is that build and the hero ports the same way.

### What we keep

- **The layer stack:** night field (`.op__night`), sky glow (`.op__sky`), ring (`.op__ring` > `.op__ring-in` > `.op__orbit` > `.op__dot`) and rays (`.op__rays`). All of it is CSS on empty `div`s, `aria-hidden`.
- **The motion:** the ring draws in on load, the statement rises and the paragraph and actions follow a beat later. The dot orbits every 42 seconds, pauses off screen, and everything stops with reduced motion.
- **The structure:** one h1 statement, one paragraph, one primary button and one text link (`.op__screen` > `.op__statement`, `.op__more`, `.op__actions`).

### What we restyle (into it-support's system and ePhoenix's brand)

| Element | Planetarium today | ePhoenix version |
|---|---|---|
| Night field | Its own dark palette | Brand dark `#1e1d28`, with the sky glow tinted from brand secondary `#085c99`, the same ground as it-support's dark blocks |
| Ring and dot | Accent `--color-5` | 1px ring in `#0d99ff` mixed at about 60%; the dot glows in `#0d99ff` (5.56:1 on `#1e1d28`) |
| Rays | Warm light | Very faint `#0d99ff` → transparent. Decorative only, kept low so text contrast holds |
| Headline | Planetarium display face | Poppins 400, sentence case, it-support's tracking (−0.035em) and size clamp (`m-text-3`, 62 → 32 px), text `#f3faff` |
| Highlighted phrase | none | A `<span>` in `#0d99ff` inside the h1 (5.56:1 on `#1e1d28`, passes for large text) |
| Paragraph | Planetarium body style | it-support `m-text`, colour `#a7a9b1` (7.1:1 on `#1e1d28`) |
| Primary button | Planetarium `m-btn` | it-support's **button on dark**: a light pill with dark text and the small accent dot in `#0d99ff` |
| Secondary action | `m-link` | it-support `m-link`, underline drawn on hover |
| Nav over the hero | n/a | it-support's `#nav` sits over the dark hero with light text, then turns into its compact pale bar on scroll as it does today |

### Admin fields (hero block)

All of these are validated on the server.

| Field | Type | Rules |
|---|---|---|
| `eyebrow` | text, optional | ≤ 40 chars, e.g. "AI and software engineering" |
| `headline` | text, required | ≤ 90 chars; rendered as the page's only h1 |
| `highlight` | text, optional | Must be an exact substring of `headline`; it is wrapped in the accent span. If it doesn't match, the server rejects it. |
| `subline` | text, required | ≤ 240 chars |
| `primary_cta` | label + link, required | Label ≤ 28 chars; link is an internal path or https URL |
| `secondary_cta` | label + link, optional | Same rules |
| `ring_media` | image, optional | An optional image shown in a circular mask **inside** the ring (logo mark, product shot or team photo), with required `alt`. Empty means the pure abstract version. This is the only new design element, built on the ring's existing circle. |
| `show_orbit` | boolean, default on | Lets the admin switch off the orbiting dot. Reduced motion still turns it off regardless. |

Nothing in the hero has a fixed count, and no copy lives in JS.

### Mobile and accessibility

- On desktop the ring is `min(47vw, 760px)` wide, set at 21% from the top. At 760 px and below the template enlarges it to 86vw at 24% from the top (and, with motion on, scales it 2.6× and pushes it down 62%). The rays stretch to 110vw. On phones the ring turns into a large backdrop behind the copy. Check at 375 and 1440 px, as each template's `AGENTS.md` asks.
- **Dead CSS to leave behind:** the planetarium's `section:opening` styles still contain rules for elements that aren't in the markup: `.op__screen--1`, the `.hw--1…5` headline words, `.op__photo-in`, `.op__glow--a`, `.op__stops` and `.op__lead`. They are left over from an earlier first screen, and the markup has blank lines where it was removed (local lines 680–686). Port only the rules for `.op__stage` and its layers, plus `.op__screen--2`, `.op__statement`, `.op__more` and `.op__actions`.
- The h1 keeps its `aria-labelledby` link to the section. All decorative layers stay `aria-hidden`.
- Focus outlines on the dark ground use `#0d99ff`.

## 5. Runner-up: app-landing-page `#hero`

Choose this if the user wants a photo and a concrete "AI in action" story on the first screen. It has the highest visual impact of the five, at the cost of looking less like the rest of the it-support pages.

- **Keep:**
  - the full-bleed photo with the dark shade
  - the two drawn arcs and the chips that glide along them (CSS `offset-path`)
  - the load-in and the scroll-away zoom
  - the proof line
  - the button and link
- **Restyle:**
  - Green dashes and the green accent become `#0d99ff`, and the dark shade becomes `#1e1d28`.
  - The chips use it-support's 14px radius and the clipped upper-left corner (`--card-cut`) instead of round bubbles.
  - Text is Poppins and the buttons are it-support's button on dark.
- **Admin fields:**
  - the same headline, highlight, subline and CTAs as §4
  - `hero_image` (required, with `alt`)
  - `messages`, **up to 3 items**, each ≤ 48 chars (for example "Agent triaged 214 tickets overnight", "Deployed to AWS in 6 min", "Model fine-tuned: +18% accuracy")
  - `proof`: a list of any length, which can hold the counters
- **Rules the server must enforce:**
  - Messages are capped at 3 because each one rides its own tuned curve.
  - The second message is hidden below 1440 px wide, so the admin UI should tell the editor that.
  - The figures in the example messages are placeholders. Real ones must come from ePhoenix.

### Which build to port

- **Port the native build: `app-landing-page-template/index.html`.** It uses CSS scroll-driven animations and loads no external scripts.
- **The local copy is the current upstream file.** I downloaded `index.html`, `index.gsap.html` and `AGENTS.md` from `https://raw.githubusercontent.com/8bsite/app-landing-page-template/main/` to the session scratchpad. All three are identical to the local files (`diff --strip-trailing-cr`). Upstream HEAD is `6ca6a7f3` (2026-11-01): "Native build: index.html runs on CSS scroll-driven animations with no libraries; the GSAP build moves to index.gsap.html".
- **The line numbers below are in `<templates>/app-landing-page-template/index.html`.**
- **`index.gsap.html` is not used.** It matches it-support's native build, so the site loads no GSAP or Lenis at all.

### Exact source to port

| Part | Lines | What it holds |
|---|---|---|
| Markup `#hero` | **847–882** | `.hero__media` (photo), `.hero__shade`, `.hero__talk` (SVG `.hero__lines` with 2 arcs and 2 flow ellipses, then 3 `.hero__chip`), `.hero__copy` > `.hero__intro` (h1 `.hero__title`, `.hero__lead`, `.hero__proof` list, `.hero__actions`) |
| `section:hero` CSS | **181–243** | Layout, the media mask and shade, arc and chip geometry (ellipses and `offset-path`, lines 194–199), copy layout, load-in and loop animations (lines 211–221), the 1440 px rule for chip 2 (line 222), and phone layout (lines 228–241) |
| Hero keyframes (load-in and loops) | **223–227**, inside `section:hero` | `hero-rise` (copy up 1.75rem), `hero-settle` (photo from 1.08 scale), `hero-draw` (arcs draw in), `hero-flow` (dashes flow), `hero-ride` (chip moves between `--hero-from` and `--hero-to`) |
| `scene:hero` CSS (scroll-away) | **575–596** | The view timeline `--hero-t1` on `#hero` (line 577). The photo scales 1 → 1.1, the copy rises −26% (−16% on phones) and the messages rise −14% (−10% on phones) as the hero scrolls out. Keyframes at lines 580–584. All of it is scoped to `[data-8b-live]`. |
| `section-script:hero` | **1244–1250** | 5-line IntersectionObserver that toggles `.is-paused` on `#hero` when it leaves the screen |
| `motion-gate` | **806–808** | Sets `data-8b-live` on `<html>` only when `animation-timeline: view()` is supported **and** the user hasn't asked for reduced motion. This is the same gate as it-support's native build, so we port it once for the whole site. |
| Shared components the hero uses | `.m-btn`, `.m-btn__wave` and hover keyframe `m-btn-talk`: **101–114**. `.m-caption`, `.m-caption-2`, `.m-caption__wave`, `.m-caption__text`: **131–139** | The hero's message bubbles and the button. Port the caption styles and restyle them (below). Use it-support's own button instead of `.m-btn`. |
| Tokens | **45–68** | Not ported. The hero's variables are remapped to ePhoenix tokens (below). |

### Token mapping for the hero

| Variable used by the hero | Linea use | ePhoenix value |
|---|---|---|
| `--color-6` | Hero ground and shade | `#1e1d28` |
| `--color-2` | Text and arcs on dark | `#f3faff` |
| `--color-4` | Flowing dashes, star icon, caption wave bars | `#0d99ff` (5.56:1 on `#1e1d28`) |
| `--color-7` | Proof ticks | `#a7a9b1` (it-support's muted-on-dark) |
| `--color-1` | Mask stop and `m-caption-2` bars | `#f3faff` |
| `--radius-4` | Caption bubble corners | it-support's 14px radius, with the clipped upper-left corner (`--card-cut`) |

### Mobile behaviour (from `section:hero` lines 228–241 and `scene:hero` lines 590–594)

- **Breakpoint:** below 48rem (768 px).
- **Photo:** moves to the bottom of the hero, 167% wide at 4:3, fading in from the top (`mask-image` 180deg). The copy sits above it, starting 6.25rem from the top.
- **Headline:** shrinks to `clamp(2.6rem, 11.5vw, 3.5rem)`.
- **Curves:** the arcs flatten into wide shallow ellipses across the bottom of the photo.
- **Messages:** 1 and 3 ride those flat curves at 0.8125rem text. Message 2 is hidden.
- **Scroll-away:** smaller on phones (copy −16%, messages −10%), with the photo origin at 62% 30%.
- **Wider screens:** message 2 shows only from 90rem (1440 px). Between 768 and 1439 px, two messages show.

For the admin, this means message 2 is the "wide-screen only" slot. Messages 1 and 3 must read well on their own, and each must stay short (≤ 48 chars). The chips use `white-space: nowrap`, so a long message would run off a phone screen.

### Reduced motion, off screen, and browsers without scroll-driven animations

| Condition | What happens |
|---|---|
| **Reduced motion is on** | All hero animations sit inside `@media (prefers-reduced-motion: no-preference)` (lines 211–221), so none run: no copy rise, no photo settle, no arc draw, no flowing dashes, no gliding messages. The motion gate also doesn't set `data-8b-live`, so the scroll-away zoom and parallax are off. The user sees the finished hero: photo, both arcs drawn, the three messages still on their curves, and the copy. Button hover still works. |
| **Hero scrolled off screen** | The IntersectionObserver (lines 1244–1250) adds `.is-paused`, which pauses the two endless loops (`hero-flow` 7s and `hero-ride` 8–11s) with `animation-play-state: paused` (line 219). They resume when the hero comes back. No `requestAnimationFrame` and no timers. |
| **No scroll-driven animation support** (Firefox, per the 8B notes) | The load-in and the loops still play, because they are plain CSS keyframes. Only the scroll-away zoom and parallax (`scene:hero`) are skipped, and the hero scrolls away normally. |
| **No JavaScript** | Everything shows and animates, but the loops can't pause off screen. The hero has no other script. |
| **Screen readers** | `.hero__shade` and the whole `.hero__talk` layer (arcs and messages) are `aria-hidden="true"`, so the messages are decorative. The admin help text should say that the h1, lead and proof list carry the real content. The photo keeps a required `alt`. |

### What changes in the port

- **The photo becomes an admin media field.** It's stored in Supabase Storage and rendered with `next/image` (`priority`, matching `fetchpriority="high"`). Keep `object-position: 50% 28%` as the default, with an optional focal-point field.
- **The three chips render from a `messages` array, max 3, validated on the server.** Their tuned `offset-path` values and timings (lines 197–199, 217–219 and the phone overrides at 237–239) are kept per slot index, so no new geometry is needed.
- **The proof list renders from `proof[]`, any length.** The star and tick icons become one icon choice per item (`star` or `tick`), both recoloured as in the token mapping.
- **The button is it-support's button on dark** (a light pill with an accent dot), replacing `.m-btn`. The secondary link uses it-support's `m-link`.
- **The h1 keeps `id="hero-title"`** and the section keeps `aria-labelledby`. The `highlight` phrase is wrapped in a `#0d99ff` span.
- **Fonts:** Poppins replaces Host Grotesk. Re-check the h1's `max-width: 6.7em` and size clamps at 375, 768, 1440 and 1920 px during the build.

## 6. What sits below the hero on the home page

This keeps the home order from `current-site-audit.md` §3 (hero → logos → why ePhoenix with counters → expertise) and uses the blocks named in `template-selection.md` §5.

1. **Hero (dark)**: planetarium `#opening` as restyled above. Its dark ground hands over to the pale page ground (`#f3faff`) with a straight edge, as it-support's dark blocks already do.
2. **Client logo strip (pale)**: a new block in it-support's pattern.
   - A hairline above it, a short label ("Trusted by teams around the world"), then a single row of greyscale logos that turn to colour on hover.
   - It wraps onto two rows on phones. It takes any count, and each logo has an optional link.
   - Placing it straight after the hero puts proof just below the fold.
3. **Why ePhoenix with counters**: it-support's `#security` dark cut-corner panel for the reasons, with a new **stat row** above its list.
   - The stat row is a hairline grid of 2–4 cells, the number in `m-text-3` and the label in `m-text-4`.
   - The numbers are **rendered on the server from the database**, so they never show "0+" before scripts run.
   - Optionally the numbers count up when they scroll into view, using the same CSS motion gate; with reduced motion they show the final value at once.
4. **Our expertise: the 8 service-highlight rows**: it-support's `#inventory` **list only** (`.inv-list` with its ruled `.inv-item` rows), now separate from the old text-only hero head.
   - Each row is a service category with one line and a link.
   - The rows keep their scroll-in slide, with the shift generated by `index % 8` (as noted in `template-selection.md` §10), so the admin can add or remove categories.
5. **The rest of the home page** follows `template-selection.md` §5: case studies (`#offices` grid), testimonials, FAQ, then the contact block with its ring. The page opens and closes on the same ring motif.

## 7. Licence

- **Planetarium and app-landing-page templates:** MIT, by 8B, the same terms as it-support (`LICENSE` in each folder). Keep the copyright notice in the source.
- **Planetarium hero:** uses no photos, so there are no Unsplash credits to carry.
- **App-landing-page hero:** its photo is Unsplash and would be replaced with ePhoenix's own image.
- **Libraries:** neither upstream native build uses GSAP or Lenis.
- **Fonts:** Poppins (OFL), self-hosted with `next/font`, replaces each template's fonts.

## 8. Files read

- **All 105 template folders:** `<templates>/*/index.html`, the first section only.
- **Shortlist:** `index.html`, `DESIGN.md` (Motion) and `AGENTS.md` for:
  - `<templates>/planetarium-website-template/`
  - `<templates>/app-landing-page-template/`
  - `<templates>/home-renovation-website-template/`
  - `<templates>/lighting-store-website-template/`
  - `<templates>/smart-home-website-template/`
- **Upstream planetarium:** `index.html` and `AGENTS.md` from `https://raw.githubusercontent.com/8bsite/planetarium-website-template/main/`. Downloaded to the session scratchpad only, and parsed without running.
- **Hosted demo links:** `https://8b.com/templates/index.json` (`links.demo`, `links.ghDemo`), and each template's `README.md`.
- **Context:**
  - `/home/dhvanil/ephoenix/website/docs/analysis/template-selection.md` (§5, §6, §10)
  - `/home/dhvanil/ephoenix/website/docs/analysis/current-site-audit.md` (§3, §4)
