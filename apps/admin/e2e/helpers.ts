import { expect, type Locator, type Page } from '@playwright/test';

// Local users from packages/db/supabase/seed.sql.
export const ADMIN = { email: 'admin@local.test', password: 'admin12345' };
export const NON_ADMIN = { email: 'nonadmin@local.test', password: 'nonadmin12345' };

export async function signIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signInAsAdmin(page: Page) {
  await signIn(page, ADMIN);
  await expect(page).toHaveURL(/\/dashboard\/overview$/);
}

/** The editor header: Save, Publish, and the rest in the Publish menu. */
export const editor = {
  save: (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click(),
  publish: (page: Page) => page.getByRole('button', { name: 'Publish', exact: true }).click(),
  /**
   * Picks an item from the menu next to Publish ("Schedule…", "Discard draft…", "Delete…"). Retries
   * the trigger: right after a save the editor remounts and a click can land on the old one.
   */
  async menu(page: Page, item: string) {
    const entry = page.getByRole('menuitem', { name: item });
    await expect(async () => {
      if (!(await entry.isVisible())) {
        await page.getByRole('button', { name: 'More publishing actions' }).click();
      }
      await expect(entry).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await entry.click();
  },
  /** Deletes the entry, confirming in the dialog. */
  async delete(page: Page) {
    await editor.menu(page, 'Delete…');
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
  },
  /**
   * Runs an action that makes the editor remount (publishing or saving a first draft moves its
   * key) and waits for the new editor, so typing afterwards is not lost to the remount.
   */
  async remountAfter(page: Page, action: () => Promise<unknown>) {
    const old = await page.locator('[data-editor-ready]').elementHandle();
    await action();
    // Gone either way: replaced by a remount, or its page replaced by a full navigation.
    await expect
      .poll(() => old?.evaluate((el) => el.isConnected).catch(() => false), { timeout: 30_000 })
      .toBe(false);
    await editorReady(page);
  },
  /** The status badge in the header (Live, Draft · not live, Unpublished changes, Scheduled…). */
  status: (page: Page) => page.getByTestId('entry-status').first()
};

/** Adds a section from the "Add a component" picker, by its name ("Pull quote"). */
export async function addComponent(page: Page, label: string) {
  await page.getByRole('button', { name: /^Add (the first|a) component$/ }).click();
  await page
    .getByRole('dialog', { name: 'Add a component' })
    .getByRole('button', { name: new RegExp(`^${label}`) })
    .click();
}

/** Opens a reference picker (its trigger) and picks a row by its label. */
export async function pickRef(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  const popup = page.locator('[role="dialog"]').filter({ has: page.getByPlaceholder('Search…') });
  await popup.getByPlaceholder('Search…').fill(option);
  await popup.getByText(option, { exact: true }).click();
}

/** Creates a draft page from the Pages list and waits for its editor. */
export async function createPage(page: Page, title: string, path: string) {
  await page.goto('/dashboard/pages');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Path').fill(path);
  await page.getByRole('button', { name: 'Create page' }).click();
  await expect(page).toHaveURL(/\/dashboard\/pages\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await editorReady(page);
}

/**
 * Opens an editor and waits until it has hydrated (the header sets data-editor-ready): text typed
 * before React hydrates a controlled input is reset to the server value.
 */
export async function openEditor(page: Page, url: string) {
  await page.goto(url);
  await editorReady(page);
}

/** Waits for an editor reached by a click (see openEditor). */
export async function editorReady(page: Page) {
  await expect(page.locator('[data-editor-ready]')).toHaveCount(1, { timeout: 30_000 });
}

/** The devices of the preview tab, by the start of their frame's title. */
export const DEVICES = ['Phone', 'Tablet', 'Laptop', 'Desktop'] as const;

/**
 * Opens the editor's device preview tab (Preview) and waits for it to be fed by the editor.
 * Returns the tab and a frame locator per device.
 */
export async function openDevicePreview(page: Page) {
  const [tab] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Preview', exact: true }).click()
  ]);
  await tab.waitForURL(/\/preview\/[a-z_]+\/[0-9a-f-]{36}$/);
  await expect(tab.getByText('Live from the editor')).toBeVisible({ timeout: 30_000 });
  const frame = (device: (typeof DEVICES)[number]) =>
    tab.frameLocator(`iframe[title^="${device} preview"]`);
  return { tab, frame };
}
