import { expect, test } from '@playwright/test';
import { signInAsAdmin } from './helpers';

test('the leads inbox filters by status and exports CSV', async ({ page }) => {
  await signInAsAdmin(page);
  await page.getByRole('link', { name: 'Leads', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/leads$/);
  await page.getByRole('link', { name: 'spam' }).click();
  await expect(page).toHaveURL(/status=spam/);

  const download = page.waitForEvent('download');
  // A link styled as a button (Base UI gives it the button role).
  await page.getByRole('button', { name: 'Export these leads as CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^leads-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('the lead hook refuses a wrong secret', async ({ request }) => {
  const res = await request.post('/api/hooks/lead', {
    headers: { 'x-lead-secret': 'wrong' },
    data: { leadId: '00000000-0000-4000-8000-000000000001' }
  });
  expect(res.status()).toBe(401);
});

test('the CSV export needs a signed-in admin', async ({ request }) => {
  const res = await request.get('/dashboard/leads/export', { maxRedirects: 0 });
  expect([302, 303, 307]).toContain(res.status());
});
