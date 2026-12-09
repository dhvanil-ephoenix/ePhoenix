import { expect, test } from '@playwright/test';

test.describe('home page', () => {
  test('has one h1, a main landmark and the site name in the title', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page).toHaveTitle(/ePhoenix Solutions/);
  });

  test('takes --color-primary from site_settings.theme', async ({ page }) => {
    await page.goto('/');
    const primary = await page.evaluate(() => ({
      // Written inline on <html> by lib/theme.ts from the database row...
      inline: document.documentElement.style.getPropertyValue('--color-primary'),
      // ...and therefore what :root computes, over the stylesheet fallback.
      computed: getComputedStyle(document.documentElement)
        .getPropertyValue('--color-primary')
        .trim()
    }));
    expect(primary.inline).toBe('#0a7dd1');
    expect(primary.computed).toBe('#0a7dd1');
  });

  test('has a working skip link to the main landmark', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });
});
