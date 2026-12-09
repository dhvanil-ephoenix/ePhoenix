import { expect, test } from '@playwright/test';

/**
 * Lead form, SEO files and headers (Phase 4). Needs a page with a lead_form block at /contact and
 * LEAD_FORM_SECRET / LEAD_SUBMIT_SECRET set. Run with the full suite in Phase 6.
 */

test.describe('lead form', () => {
  test('a first page view sets the fill-time cookie', async ({ page, context }) => {
    await page.goto('/contact');
    const cookie = (await context.cookies()).find((c) => c.name === 'site_lf');
    expect(cookie?.httpOnly).toBe(true);
  });

  test('submits, and shows the success message', async ({ page }) => {
    await page.goto('/contact');
    const form = page.locator('main form').first();
    test.skip((await form.count()) === 0, 'no lead form on /contact');
    await page.waitForTimeout(3500);
    await form.locator('[name="fullName"]').fill('E2E Test');
    await form.locator('[name="email"]').fill('e2e@example.com');
    await form.locator('[name="projectDetails"]').fill('Testing the lead form.');
    await form.getByRole('button').click();
    await expect(page.locator('main output')).toBeVisible();
  });

  test('a submit right after loading is refused', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/contact');
    const form = page.locator('main form').first();
    test.skip((await form.count()) === 0, 'no lead form on /contact');
    await form.locator('[name="fullName"]').fill('Fast Bot');
    await form.locator('[name="email"]').fill('bot@example.com');
    await form.locator('[name="projectDetails"]').fill('Too fast.');
    await form.getByRole('button').click();
    await expect(form.getByRole('alert')).toBeVisible();
    await context.close();
  });

  test('works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/contact');
    const form = page.locator('main form').first();
    test.skip((await form.count()) === 0, 'no lead form on /contact');
    await page.waitForTimeout(3500);
    await form.locator('[name="fullName"]').fill('No JS');
    await form.locator('[name="email"]').fill('nojs@example.com');
    await form.locator('[name="projectDetails"]').fill('Progressive enhancement.');
    await form.locator('button[type="submit"]').click();
    await expect(page.locator('main output')).toBeVisible();
    await context.close();
  });
});

test.describe('SEO files and headers', () => {
  test('/llms.txt lists the site', async ({ request }) => {
    const res = await request.get('/llms.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/plain');
    expect(await res.text()).toMatch(/^# .+/);
  });

  test('an unknown IndexNow key file is 404', async ({ request }) => {
    expect((await request.get(`/${'0'.repeat(32)}.txt`)).status()).toBe(404);
  });

  test('pages send the security headers', async ({ request }) => {
    const headers = (await request.get('/')).headers();
    expect(headers['content-security-policy']).toContain('frame-ancestors');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
  });
});
