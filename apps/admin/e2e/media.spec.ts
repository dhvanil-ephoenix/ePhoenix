import { expect, test } from '@playwright/test';
import { signInAsAdmin } from './helpers';

// A 1×1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test('an image needs alt text, then uploads, then can be deleted', async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto('/dashboard/media');
  await page.getByRole('button', { name: 'Upload' }).click();

  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Choose files or drop them here')
    .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: PNG });
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: /Alt text is required/ })).toBeVisible();

  const alt = `E2E pixel ${Date.now()}`;
  await dialog.getByLabel('Alt text *').fill(alt);
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByText('Added to the library.')).toBeVisible();

  const card = page.getByRole('listitem').filter({ hasText: alt });
  await expect(card.getByText(/1 × 1/)).toBeVisible();
  await card.getByRole('button', { name: `Details of ${alt}` }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Usage' }).click();
  await expect(sheet.getByText('Not used anywhere. It can be deleted.')).toBeVisible();

  await sheet.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(
    page.getByText('Deleted. Restore it from Changes if you need it again.')
  ).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: alt })).toHaveCount(0);
});

test('an SVG is refused before upload', async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto('/dashboard/media');
  await page.getByRole('button', { name: 'Upload' }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Choose files or drop them here')
    .setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
});
