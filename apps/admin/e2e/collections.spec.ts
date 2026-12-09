import { expect, test } from '@playwright/test';
import { editor, editorReady, openEditor, signInAsAdmin } from './helpers';

test.describe.configure({ mode: 'serial' });

const question = `E2E question ${Date.now().toString(36)}?`;

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

test('an FAQ goes through draft, publish and delete', async ({ page }) => {
  await page.goto('/dashboard/content/faq');
  // The New button is a link to the blank editor.
  await page.getByRole('link', { name: 'New question' }).click();
  await editorReady(page);
  await page.getByLabel('Question *').fill(question);
  await page.getByLabel('Answer *').fill('Yes, always.');
  await editor.save(page);
  await expect(page).toHaveURL(/\/dashboard\/content\/faq\/[0-9a-f-]{36}$/);
  await expect(editor.status(page)).toHaveText(/Draft/);

  await page.goto('/dashboard/content/faq');
  await expect(
    page.getByRole('row', { name: new RegExp(question) }).getByText('Draft · not live')
  ).toBeVisible();
  await page.getByRole('link', { name: question }).click();
  await editor.publish(page);
  await expect(page.getByText('Published. The site refreshes in a moment.')).toBeVisible();

  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/content\/faq$/);
  await expect(page.getByRole('link', { name: question })).toHaveCount(0);
});

test('a stat value is capped at 12 characters', async ({ page }) => {
  await openEditor(page, '/dashboard/content/stat/new');
  const value = page.getByLabel('Value (as shown) *');
  await value.fill('1234567890123');
  await expect(value).toHaveValue('123456789012');
});

test('a client needs a logo from the media library', async ({ page }) => {
  await openEditor(page, '/dashboard/content/client/new');
  await page.getByLabel('Name *').fill('No logo');
  await editor.save(page);
  await expect(page.getByText(/needs? fixing before this can be saved\./)).toBeVisible();
});

test('the content screens are in the sidebar', async ({ page }) => {
  for (const name of ['Pages', 'Testimonials', 'FAQs', 'Clients', 'Stats', 'Team', 'Authors']) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }
});
