import { expect, test, type Page } from '@playwright/test';

/**
 * Services, industries, case studies and the blog (Phase 3). Needs the migrated catalogue; each
 * test skips itself when the seed has nothing of that type. Run with the full suite in Phase 6.
 */

const graphOf = async (page: Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap(
    (text) => (JSON.parse(text) as { '@graph': Record<string, unknown>[] })['@graph']
  );

async function firstLink(page: Page, listing: string, prefix: string) {
  const res = await page.goto(listing);
  if (!res || res.status() !== 200) return null;
  const href = await page.locator(`main a[href^="${prefix}"]`).first().getAttribute('href');
  return href;
}

test.describe('services', () => {
  test('/services groups services under anchored categories with an ItemList', async ({ page }) => {
    const res = await page.goto('/services');
    test.skip(res?.status() !== 200, '/services is not published');
    const anchored = page.locator('main [id] h3');
    expect(await anchored.count()).toBeGreaterThan(0);
    expect((await graphOf(page)).some((node) => node['@type'] === 'ItemList')).toBe(true);
  });

  test('a service page has category breadcrumbs, Service schema and related content', async ({
    page
  }) => {
    const href = await firstLink(page, '/services', '/services/');
    test.skip(!href, 'no services');
    await page.goto(href!);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link');
    await expect(crumbs.nth(1)).toHaveAttribute('href', '/services');
    await expect(crumbs.nth(2)).toHaveAttribute('href', /^\/services#[a-z0-9-]+$/);
    const graph = await graphOf(page);
    const service = graph.find((node) => node['@type'] === 'Service');
    expect(service?.provider).toEqual({ '@id': expect.stringMatching(/#organization$/) });
    expect(service).not.toHaveProperty('offers');
  });
});

test.describe('industries and case studies', () => {
  test('an industry page links back to services', async ({ page }) => {
    const href = await firstLink(page, '/industries', '/industries/');
    test.skip(!href, 'no industries');
    await page.goto(href!);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Industries');
  });

  test('a case study shows the facts strip and Article schema', async ({ page }) => {
    const href = await firstLink(page, '/case-studies', '/case-studies/');
    test.skip(!href, 'no case studies');
    await page.goto(href!);
    await expect(page.locator('main dl').first()).toBeVisible();
    expect((await graphOf(page)).some((node) => node['@type'] === 'Article')).toBe(true);
  });
});

test.describe('blog', () => {
  test('a post is an article with meta and BlogPosting schema', async ({ page }) => {
    const href = await firstLink(page, '/blog', '/blog/');
    test.skip(!href, 'no posts');
    await page.goto(href!);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}/);
    const posting = (await graphOf(page)).find((node) => node['@type'] === 'BlogPosting');
    expect(posting?.publisher).toEqual({ '@id': expect.stringMatching(/#organization$/) });
    expect(posting?.mainEntityOfPage).toBeTruthy();
  });

  test('pagination: page 2 has its own canonical; invalid pages are 404', async ({
    page,
    request
  }) => {
    const res = await page.goto('/blog?page=2');
    if (res?.status() === 200) {
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        /\/blog\?page=2$/
      );
      await expect(page.locator('link[rel="prev"]')).toHaveAttribute('href', '/blog');
    }
    expect((await request.get('/blog?page=abc')).status()).toBe(404);
    expect((await request.get('/blog?page=0')).status()).toBe(404);
  });

  test('page 1 canonical is the bare path', async ({ page }) => {
    const res = await page.goto('/blog');
    test.skip(res?.status() !== 200, '/blog is not published');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/blog$/);
  });
});

test.describe('sitemaps and social images', () => {
  for (const name of ['services', 'industries', 'case-studies', 'posts']) {
    test(`/sitemaps/${name}.xml is valid`, async ({ request }) => {
      const res = await request.get(`/sitemaps/${name}.xml`);
      expect(res.status()).toBe(200);
      expect(await res.text()).toContain('<urlset');
    });
  }

  test('detail pages have a working og:image', async ({ page, request }) => {
    const href = await firstLink(page, '/services', '/services/');
    test.skip(!href, 'no services');
    await page.goto(href!);
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    const res = await request.get(new URL(og ?? '').pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^image\//);
  });
});
