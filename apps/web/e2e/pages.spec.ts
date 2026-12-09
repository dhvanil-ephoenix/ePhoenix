import { expect, test } from '@playwright/test';

/**
 * Page builder output. Needs the seeded pages (home with a hero, /about, /contact) and their
 * blocks. Written in Phase 2, run with the full suite in Phase 6.
 */

test.describe('hero', () => {
  test('the home hero is the thesis: one h1, the facts line and two buttons', async ({ page }) => {
    await page.goto('/');
    const thesis = page.locator('section[data-8b-section="thesis"]').first();
    test.skip((await thesis.count()) === 0, 'home has no hero with messages');
    await expect(thesis.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(thesis.locator('.thesis__facts')).toContainText('·');
    await expect(thesis.locator('.thesis__actions a')).toHaveCount(2);
  });

  test('the home hero photo is the eagerly loaded LCP image', async ({ page }) => {
    await page.goto('/');
    const img = page.locator('section[data-8b-section="thesis"][data-photo] img').first();
    test.skip((await img.count()) === 0, 'the hero has no photo');
    await expect(img).toHaveAttribute('fetchpriority', 'high');
    await expect(img).not.toHaveAttribute('loading', 'lazy');
  });

  test('an inner page head loads its photo eagerly as the LCP, under the h1', async ({ page }) => {
    const res = await page.goto('/about');
    test.skip(res?.status() !== 200, '/about is not published');
    const head = page.locator('section[data-8b-section="page-head"]').first();
    await expect(head.getByRole('heading', { level: 1 })).toBeVisible();
    const img = head.locator('img').first();
    await expect(img).toHaveAttribute('fetchpriority', 'high');
    await expect(img).not.toHaveAttribute('loading', 'lazy');
  });

  test('reduced motion leaves the page still', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/');
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('section[data-8b-section="thesis"] *')].map(
        (el) => getComputedStyle(el).animationName
      )
    );
    expect(names.every((name) => name === 'none')).toBe(true);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-8b-live'))).toBe(
      false
    );
    await context.close();
  });
});

test.describe('custom pages', () => {
  test('/about renders from the page builder with breadcrumbs and AboutPage schema', async ({
    page
  }) => {
    const res = await page.goto('/about');
    test.skip(res?.status() === 404, '/about is not published');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const graph = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(
      ''
    );
    expect(graph).toContain('"AboutPage"');
    expect(graph).toContain('"BreadcrumbList"');
  });

  test('FAQ blocks are native disclosures and emit FAQ schema', async ({ page }) => {
    for (const path of ['/', '/about', '/contact']) {
      await page.goto(path);
      const details = page.locator('main details');
      if ((await details.count()) === 0) continue;
      await details.first().locator('summary').click();
      await expect(details.first()).toHaveAttribute('open', '');
      const graph = (
        await page.locator('script[type="application/ld+json"]').allTextContents()
      ).join('');
      expect(graph).toContain('"Question"');
      return;
    }
    test.skip(true, 'no FAQ block on the seeded pages');
  });

  test('the lead form has labelled fields named as on the live site', async ({ page }) => {
    await page.goto('/contact');
    const form = page.locator('main form').first();
    test.skip((await form.count()) === 0, 'no lead form on /contact');
    for (const name of [
      'fullName',
      'email',
      'phoneNumber',
      'companyName',
      'projectDetails',
      'agreeToMarketing'
    ]) {
      const field = form.locator(`[name="${name}"]`);
      await expect(field).toHaveCount(1);
      const id = await field.getAttribute('id');
      await expect(form.locator(`label[for="${id}"]`)).toHaveCount(1);
    }
    await form.getByRole('button').click();
    await expect(form.locator('[aria-invalid="true"]').first()).toBeFocused();
  });

  test('an unknown nested path is a 404', async ({ page }) => {
    expect((await page.goto('/no/such/page'))?.status()).toBe(404);
  });
});

test.describe('social images', () => {
  test('pages point og:image at an image that loads', async ({ page, request }) => {
    await page.goto('/');
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og).toBeTruthy();
    const res = await request.get(new URL(og ?? '').pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^image\//);
  });

  test('the generated image is 404 for a page that does not exist', async ({ request }) => {
    expect((await request.get('/og/no-such-page')).status()).toBe(404);
  });
});
