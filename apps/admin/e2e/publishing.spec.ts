import { expect, test } from '@playwright/test';
import { editor, openEditor, signInAsAdmin } from './helpers';

// These specs change content, so they run one after another.
test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

test('saving the footer creates a draft and leaves the live footer alone', async ({ page }) => {
  await openEditor(page, '/dashboard/footer');
  const copyright = page.getByLabel('Copyright line');
  const original = await copyright.inputValue();

  await copyright.fill('© {year} {name}. Draft check.');
  await editor.save(page);
  await expect(page.getByText('Draft saved. Not live yet.')).toBeVisible();
  await expect(editor.status(page)).toHaveText(/Unpublished changes/);

  await page.goto('/dashboard/publishing');
  const row = page.getByRole('row', { name: /Footer/ });
  await expect(row.getByText('Draft')).toBeVisible();

  // Clean up: discard the draft; the live value is unchanged.
  await row.getByRole('button', { name: /^More actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Discard draft…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByText('Discarded')).toBeVisible();
  await openEditor(page, '/dashboard/footer');
  await expect(page.getByLabel('Copyright line')).toHaveValue(original);
});

test('publishing the footer records a revision that can be restored', async ({ page }) => {
  await openEditor(page, '/dashboard/footer');
  await page.getByLabel('Copyright line').fill('© {year} {name}. All rights reserved.');
  await editor.publish(page);
  await expect(page.getByText('Published. The site refreshes in a moment.')).toBeVisible();
  await expect(editor.status(page)).toHaveText(/^Live$/);

  // The newest Footer row is the version now live (no Restore); the one before it can come back.
  await page.goto('/dashboard/publishing?tab=history');
  const footer = page.getByRole('row', { name: /Footer/ });
  await expect(footer.first().getByText(/^v\d+ · Published$/)).toBeVisible();
  await expect(footer.first().getByRole('button', { name: 'Restore as draft' })).toHaveCount(0);
  await footer.nth(1).getByRole('button', { name: 'Restore as draft' }).click();
  await expect(page.getByText('Restored as a draft. Publish it when ready.')).toBeVisible();

  await page.goto('/dashboard/publishing');
  await page
    .getByRole('row', { name: /Footer/ })
    .getByRole('button', { name: /^More actions for/ })
    .click();
  await page.getByRole('menuitem', { name: 'Discard draft…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
});

test('an unsafe navigation link is refused before saving', async ({ page }) => {
  await openEditor(page, '/dashboard/navigation');
  const firstLink = page.getByLabel('Link').first();
  await firstLink.fill('javascript:alert(1)');
  await editor.save(page);
  await expect(page.getByText(/needs? fixing before this can be saved\./)).toBeVisible();
  await expect(
    page.getByText('Use a site path such as /services or a full https:// link').first()
  ).toBeVisible();
});

test('the navigation builder reorders items', async ({ page }) => {
  await openEditor(page, '/dashboard/navigation');
  // Top-level items by field name (each item's nested links have Label fields too).
  const label = (i: number) => page.locator(`input[name="items[${i}].label"]`);
  const first = await label(0).inputValue();
  await page.getByRole('button', { name: 'Move item 1 down' }).click();
  await expect(label(1)).toHaveValue(first);
});

test('settings show a live contrast check', async ({ page }) => {
  await openEditor(page, '/dashboard/settings');
  await expect(page.getByRole('heading', { name: 'Contrast check (WCAG 2.2)' })).toBeVisible();
  await expect(page.getByText('Body text (dark on white)')).toBeVisible();
});

test('the schedule picker only offers future times', async ({ page }) => {
  await openEditor(page, '/dashboard/settings');
  await editor.menu(page, 'Schedule…');
  const at = page.getByLabel('Publish on');
  await expect(at).toBeVisible();
  const min = await at.getAttribute('min');
  expect(min && new Date(min).getTime()).toBeGreaterThan(Date.now());
});
