import { expect, test } from '@playwright/test';
import { createPage, editor, openEditor, signInAsAdmin } from './helpers';

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

test('pages have checklist scores and a detail view with previews', async ({ page }) => {
  // The seed has no pages: publish one to score.
  await createPage(page, 'E2E SEO page', `/e2e-seo-${Date.now().toString(36)}`);
  const editorUrl = page.url();
  await editor.publish(page);
  await expect(editor.status(page)).toHaveText(/^Live$/);

  await page.goto('/dashboard/seo');
  const first = page.getByRole('row').nth(1).getByRole('link');
  await first.click();
  await expect(page.getByRole('heading', { name: /Checklist/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Search result preview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Social share preview' })).toBeVisible();

  // Clean up.
  await page.goto(editorUrl);
  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/pages$/);
});

test('redirects can be added and removed', async ({ page }) => {
  const source = `/e2e-old-${Date.now().toString(36)}`;
  await page.goto('/dashboard/seo?tab=redirects');
  await page.getByLabel('Old address *').fill(source);
  await page.getByLabel('New address *').fill('/contact');
  await page.getByRole('button', { name: 'Add redirect' }).click();
  await expect(page.getByText('Redirect published.')).toBeVisible();
  await page.getByRole('button', { name: `Delete the redirect from ${source}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Redirect removed.')).toBeVisible();
});

test('orphan and broken-link reports load', async ({ page }) => {
  await page.goto('/dashboard/seo?tab=orphans');
  await expect(page.getByRole('link', { name: 'Orphan pages' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await page.goto('/dashboard/seo?tab=broken');
  await expect(page.getByRole('link', { name: 'Broken links' })).toHaveAttribute(
    'aria-current',
    'page'
  );
});

test('settings take analytics and search-engine keys', async ({ page }) => {
  await openEditor(page, '/dashboard/settings');
  await page.getByLabel('GA4 measurement id').fill('UA-123');
  await editor.save(page);
  await expect(page.getByText(/The GA4 id looks like G-/)).toBeVisible();
});
