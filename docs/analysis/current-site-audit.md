# Current site audit: ephoenixsolutions.com

Audited 2026-11-11 by the team lead, from the live HTML, `sitemap.xml` and the compiled CSS.

## 1. What it is today

- **Stack:** Next.js (App Router, `/_next/static`, `next/image`) with Tailwind CSS v4 tokens. Every word, image and list is hardcoded in the build, so changing anything needs a developer and a redeploy. That is what we are replacing.
- **Canonical host:** `https://www.ephoenixsolutions.com`. The bare domain redirects to `www`.
- **Business:** ePhoenix Solutions, based in Ahmedabad, India. It is an IT services company covering AI/GenAI development, custom software, MVPs, cloud/DevOps, QA, IoT, data/Power BI, digital marketing/SEO and staff augmentation.
- **Home `<title>`:** "Digital Marketing & AI Development Company | ePhoenix Solutions"
- **Home meta description:** "…AI development, digital marketing, MVP builds, and cloud solutions… expert engineers in 8–12 weeks."

## 2. Page inventory (64 URLs in sitemap)

| Group | Count | URLs |
|---|---|---|
| Home | 1 | `/` |
| Static pages | 3 | `/about`, `/contact`, `/clients` |
| Listing pages | 4 | `/services`, `/industries`, `/case-studies`, `/blog` |
| Legal | 2 | `/privacy-policy`, `/terms-of-use` |
| Service detail | 38 | `/services/<slug>` |
| Industry detail | 7 | `/industries/<slug>` |
| Case study detail | 6 | `/case-studies/<slug>` |
| Blog post | 3 | `/blog/<slug>` |

**Service categories** (the headings on `/services`, which group the 38 service pages): Custom Software Engineering · AI & Generative Solutions · Cloud & DevOps Enablement · Quality Engineering & Testing · IoT & Edge Solutions · Data Analytics & Power BI · Digital Marketing & SEO · Hire Dedicated Teams.

**Service slugs:** advanced-analytics, ai-data-consulting, application-support, autonomous-ai-agents, aws-engineering, chatgpt-integration, cloud-ai-engineering, cloud-consulting, custom-integration-solutions, dataops, data-visualization, dedicated-development-teams, ecommerce-seo, functional-testing, genai-consulting, generative-ai-development, hire-ai-developers, hire-dedicated-developers, hire-remote-developers, iot-app-development, legacy-system-modernization, marketing-analytics, marketing-automation, ml-engineering, mobile-application-development, model-fine-tuning, mvp-development-services, performance-marketing, performance-testing, power-bi-solutions, qa-strategy, security-testing, seo-content-marketing, staff-augmentation, test-automation, uat-governance, ui-ux-design, web-application-development.

**Industry slugs:** healthcare, finance-banking, retail-ecommerce, manufacturing, transportation-logistics, media-entertainment, security-industries.

**Case study slugs:** connected-digital-therapy, digital-video-training, law-firm-seo, mdlink-healthcare, mortgage-lead-generation, pb-tractors.

**Blog slugs:** agentic-ai-vs-traditional-automation, generative-ai-for-healthcare, how-ai-agents-are-transforming-b2b-operations.

## 3. Page anatomy (the sections the admin must control)

### Home `/`
1. Hero: H1 "Empowering Your Digital Journey: Where Innovation Meets Excellence", with a sub-headline.
2. "Trusted by Teams Around the World": client logo strip (around 15 logos, some link to the client's site or Play Store app).
3. "Why Choose ePhoenix": 4 animated counters (they render `0+` before JS runs, so values come from JS) and reasons.
4. "Our Expertise, Your Advantage": service highlights.
5. "Our Project Success Stories": case study cards (all 6).
6. "What Our Clients Say": testimonials.
7. "Have any Question?": FAQ (6 Q&As).
8. "Let's Work Together": lead form and contact block.

### Shared layout (every page)
- **Header:** nav with Services and Industries mega-menus, and a CTA.
- **Footer:** Location, Contact Number, Email, Address, "We Are Available" hours, Follow Us (Instagram, LinkedIn), Our Recognition (badges), Quick Links, Industries list, Our Services list.
- **Lead form** "Let's Work Together", repeated on most pages. Fields: `fullName`, `email`, `phoneNumber`, `companyName`, `projectDetails`, `agreeToMarketing` (checkbox).
- **Testimonials** block, repeated on most pages.

### About `/about`
Hero → About ePhoenix ("Reliable IT Support & Innovative Digital Solutions") → 4 counters → Core Values (6 cards: Innovation First, Client-Centric Approach, Reliability & Trust, Excellence in Execution, Continuous Growth, Integrity & Accountability) → Team ("Meet the creative minds behind our success") → Mission → Vision → "Types of Custom Software We Develop" (6 cards) → Testimonials → Lead form.

### Clients `/clients`
Hero → logo wall → "Outcomes We've Engineered" (5 metric cards, e.g. 99.99% reliability, 35% cost reduction, 200x scale, 3x faster) → Testimonials → "Across Every Industry That Matters" (6 cards) → CTA "Ready to Build Something Great" → Lead form.

### Contact `/contact`
Hero → Lead form → "Global Connectivity" (offices/map) → FAQ.

### Services listing `/services`
Hero → 8 category groups, each listing its service pages.

### Service detail `/services/<slug>` (38 pages, one flexible skeleton)
Every service page uses the same set of section types, but in a different order and with a different number of items:
- **Hero:** multi-line H1 with a highlighted phrase.
- **Problem / "Gap":** a heading plus 3 to 5 pain-point cards.
- **Capabilities grid:** 4 to 6 cards.
- **Process / methodology:** 4 to 6 numbered steps.
- **"Who this is for":** 3 persona cards.
- **Why ePhoenix / proof** (optional).
- **Pull quote** (optional), e.g. "Business intelligence is not about pretty charts."
- **Testimonials** (optional).
- **FAQ:** a page-specific list (optional).
- **CTA banner:** a page-specific line, e.g. "Schedule a Technical Deep Dive".

**Data model conclusion:** a service page cannot be a fixed form. It needs an **ordered list of typed section blocks**, where each block is editable, can be reordered or hidden, and has its own repeatable items. The same block library also covers industry pages and the home page.

### Industries listing `/industries` and detail `/industries/<slug>`
- **Listing:** 7 cards.
- **Detail:** Hero → Dilemma/problem → Ecosystem → Platforms (4 cards) → Outcomes (4 cards plus "Performance Signals" metrics) → Tech frameworks (logos) → related case studies (relation to case studies) → Testimonials → FAQ → Lead form.

### Case studies listing and detail
- **Listing:** grid of 6 cards.
- **Detail:** Hero → meta facts (Duration, Industry, Services, Technologies) → Key Objective → Core Challenges → The ePhoenix Approach → Result → Future Scalability → Testimonials → Lead form.
- **Relations:** each case study links to an industry and to services.

### Blog listing and post
- **Listing:** "Latest Blog Posts" cards.
- **Post:** a long rich-text article with H2/H3 headings, numbered lists and phases. This needs a rich-text editor (Lexical in Mahesh), plus a cover image, author, date, tags and SEO fields.

### Legal
Privacy Policy and Terms of Use: single rich-text pages.

## 4. Brand and contact data (to seed the site settings)

- **Colours:** primary `#0d99ff`, secondary `#085c99`, dark text/background `#1e1d28`, light tint `#f3faff`, border `#e7e7e7`, accent red `#ff4c3b`.
- **Font:** Poppins.
- **Phones:** +91 87350 57419, +91 99242 74295
- **Emails:** getstarted@ephoenixsolutions.com (sales), hr@ephoenixsolutions.com (careers)
- **Address:** B-704, Titanium Heights, Corporate Rd, opp. Vodafone House, Prahlad Nagar, Ahmedabad, Gujarat 380015
- **Social:** Instagram `ephoenixtechnologies`, LinkedIn `company/ephoenix-technologies`
- **Client logos:** stored as `/images/clients/our_clients/*.webp`. They must be downloaded and migrated into Supabase Storage.

## 5. Content entities the admin must manage

| Entity | Approx. count | Notes |
|---|---|---|
| Site settings | 1 | Logo, colours, font, contacts, address, hours, socials, recognition badges, default SEO |
| Navigation and footer | 1 each | Mega-menu groups are generated from service categories and industries, plus manual links |
| Pages (static) | 8 | Home, About, Clients, Contact, and the 4 listing heroes, built from section blocks |
| Service categories | 8 | Ordered; group the services |
| Services | 38 | Slug, category, SEO, ordered section blocks |
| Industries | 7 | Slug, card, SEO, section blocks, related case studies |
| Case studies | 6 | Facts, rich sections, industry and service relations, cover image |
| Blog posts | 3 | Rich text, author, date, tags, SEO, draft/publish |
| Testimonials | shared | Reusable; chosen per page or block |
| FAQs | shared and per-page | Reusable FAQ items with per-page selection |
| Client logos | ~15 | Logo, name, link, order |
| Team members | — | About page team |
| Stats / counters | shared | Value, suffix, label |
| Legal pages | 2 | Rich text |
| Lead submissions | — | From the lead form. Stored in the DB, with an admin inbox and email notification |

## 6. Must-keep for SEO during the rebuild

- Keep **every one of the 64 URLs and slugs exactly**. Any slug change needs a 301 redirect managed in the admin.
- Per-page title, description, OG image and canonical tags. Generate `sitemap.xml` and `robots.txt` from the database.
- Counters currently render `0+` in the server HTML. In the rebuild, render the real numbers on the server, so crawlers see them.

## 7. Open questions for the user (for the team lead to raise)

1. Should we keep the current URL structure exactly (recommended, for SEO), or is a restructure allowed?
2. Is the content migrated 1:1 from the live site, or will the client rewrite copy?
3. Where should lead-form submissions be emailed, and is there a CRM to forward them to?
4. Hosting target: Vercel plus Supabase, like the Mahesh project?
