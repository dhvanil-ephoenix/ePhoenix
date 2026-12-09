import { expect, test } from '@playwright/test';
import { signInAsAdmin } from './helpers';

test('the owner sees Users & roles and cannot remove themselves', async ({ page }) => {
  await signInAsAdmin(page);
  await page.getByRole('link', { name: 'Users & roles' }).click();
  await expect(page).toHaveURL(/\/dashboard\/users$/);
  const me = page.getByRole('row', { name: /admin@local\.test/ });
  await expect(me.getByText('owner')).toBeVisible();
  await me.getByRole('button', { name: 'Actions for admin@local.test' }).click();
  await expect(page.getByRole('menuitem', { name: 'Remove' })).toHaveCount(0);
});

test('the last owner cannot be demoted', async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto('/dashboard/users');
  await page.getByRole('button', { name: 'Actions for admin@local.test' }).click();
  await page.getByRole('menuitem', { name: 'Make editor' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Make editor' }).click();
  await expect(page.getByText('Keep at least one owner.')).toBeVisible();
});

test('an invalid invite is refused in the form', async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto('/dashboard/users');
  await page.getByRole('button', { name: 'Invite someone' }).click();
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByText('Enter a valid email')).toBeVisible();
});
