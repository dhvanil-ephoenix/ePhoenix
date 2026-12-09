import { expect, test } from '@playwright/test';

/**
 * Site shell, SEO core, redirects and preview. Runs against `next start`/`next dev` on :3101 with
 * the local database seeded (site_settings, header_nav and footer globals).
 * Run once in Phase 6 with the rest of the suite.
 */

test.describe('shell', () => {
  test('header and footer render from the database', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('header').first();
    await expect(header.getByRole('link').first()).toHaveAttribute('href', '/');
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(String(new Date().getFullYear()));
  });

  test('the mega-menu is a keyboard-operable disclosure', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop navigation');
    await page.goto('/');
    const trigger = page
      .getByRole('navigation', { name: 'Main' })
      .locator('button[aria-controls]')
      .first();
    test.skip((await trigger.count()) === 0, 'header_nav has no mega-menu item');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`#${await trigger.getAttribute('aria-controls')}`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('the mobile menu opens as a modal dialog and closes with Escape', async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, 'mobile navigation');
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.click();
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(menu).toBeFocused();
  });

  test('the 404 page keeps the shell and is not indexable', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Next adds its own noindex to a 404 beside ours: every robots tag must say noindex.
    const robots = await page
      .locator('meta[name="robots"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('content') ?? ''));
    expect(robots.length).toBeGreaterThan(0);
    expect(robots.every((content) => /noindex/.test(content))).toBe(true);
    await expect(page.getByRole('contentinfo')).toBeVisible();
  });
});

test.describe('SEO core', () => {
  test('home has an absolute canonical without a trailing slash and social cards', async ({
    page
  }) => {
    await page.goto('/');
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toMatch(/^https?:\/\/[^/]+$/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      canonical ?? ''
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', /summary/);
  });

  test('JSON-LD forms one graph: organisation, website, page and breadcrumbs', async ({ page }) => {
    await page.goto('/');
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const nodes = blocks.flatMap(
      (text) => (JSON.parse(text) as { '@graph': { '@type': string; '@id': string }[] })['@graph']
    );
    const types = nodes.map((node) => node['@type']);
    expect(types).toEqual(
      expect.arrayContaining(['ProfessionalService', 'WebSite', 'WebPage', 'BreadcrumbList'])
    );
    const org = nodes.find((node) => node['@type'] === 'ProfessionalService');
    expect(org?.['@id']).toMatch(/#organization$/);
    for (const text of blocks) expect(text).not.toMatch(/<\/script/i);
  });

  test('robots.txt blocks crawling outside production', async ({ request }) => {
    const body = await (await request.get('/robots.txt')).text();
    if (process.env.NEXT_PUBLIC_SITE_ENV === 'production') {
      expect(body).toContain('Allow: /');
      expect(body).toMatch(/Sitemap: .*\/sitemap\.xml/);
    } else {
      expect(body).toContain('Disallow: /');
    }
  });

  test('sitemap.xml is an index that links to valid child sitemaps', async ({ request }) => {
    const index = await request.get('/sitemap.xml');
    expect(index.headers()['content-type']).toContain('application/xml');
    const xml = await index.text();
    expect(xml).toContain('<sitemapindex');
    const child = xml.match(/<loc>([^<]+)<\/loc>/)?.[1];
    expect(child).toBeTruthy();
    const childRes = await request.get(new URL(child ?? '').pathname);
    expect(childRes.status()).toBe(200);
    expect(await childRes.text()).toContain('<urlset');
  });
});

test.describe('canonical URLs and redirects', () => {
  test('a trailing slash gets one 308 to the canonical path', async ({ request }) => {
    const res = await request.get('/This-Page-Does-Not-Exist/?x=1', { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    expect(res.headers().location).toMatch(/\/this-page-does-not-exist\?x=1$/);
  });
});

test.describe('preview', () => {
  test('an invalid token is refused and sets no cookie', async ({ request }) => {
    const res = await request.get(`/api/preview?token=${'0'.repeat(64)}&path=/`, {
      maxRedirects: 0
    });
    expect(res.status()).toBe(401);
    expect(res.headers()['set-cookie']).toBeUndefined();
  });

  test('a malformed token is refused', async ({ request }) => {
    const res = await request.get('/api/preview?token=not-a-token', { maxRedirects: 0 });
    expect(res.status()).toBe(401);
  });

  test('exit never redirects off-site', async ({ request }) => {
    const res = await request.post('/api/preview/exit?path=//evil.example', { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(new URL(res.headers().location ?? '', 'http://x').pathname).toBe('/');
  });
});
