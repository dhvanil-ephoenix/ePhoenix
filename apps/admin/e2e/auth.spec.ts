import { expect, test } from '@playwright/test';
import { ADMIN, NON_ADMIN, signIn } from './helpers';

test('an anonymous visitor is sent to /login', async ({ page }) => {
  await page.goto('/dashboard/overview');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Foverview$/);
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('a wrong password shows the generic error', async ({ page }) => {
  await signIn(page, { email: ADMIN.email, password: 'wrong-password' });
  await expect(page.getByText('Incorrect email or password.')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('a signed-in user who is not an admin is rejected', async ({ page }) => {
  await signIn(page, NON_ADMIN);
  await expect(page).toHaveURL(/\/login\?error=not-admin$/);
  await expect(
    page.getByText('This account does not have access to the admin panel.')
  ).toBeVisible();

  // The session was cleared: the dashboard sends them back to /login.
  await page.goto('/dashboard/overview');
  await expect(page).toHaveURL(/\/login/);
});

test('an admin reaches the overview with the site name from the database', async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page).toHaveURL(/\/dashboard\/overview$/);
  await expect(page.getByTestId('site-name')).toHaveText('ePhoenix Solutions');
  await expect(page.getByTestId('admin-email')).toHaveText(ADMIN.email);
});
