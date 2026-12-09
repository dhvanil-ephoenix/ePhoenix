import { expect, test } from '@playwright/test';
import {
  addComponent,
  createPage,
  DEVICES,
  editor,
  editorReady,
  openDevicePreview,
  signInAsAdmin
} from './helpers';

// These specs create and change content, so they run one after another.
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const path = `/e2e-${run}`;
const title = `E2E page ${run}`;

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

test('a bad path is refused when creating a page', async ({ page }) => {
  await page.goto('/dashboard/pages');
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByLabel('Title').fill('Bad path');
  await page.getByLabel('Path').fill('/Not Valid');
  await page.getByRole('button', { name: 'Create page' }).click();
  await expect(page.getByText(/lower-case words joined by/)).toBeVisible();
});

test('create a page, add and arrange sections, and see them on every device as you type', async ({
  page
}) => {
  await createPage(page, title, path);

  // Add a quote and a CTA banner from the component picker.
  await addComponent(page, 'Pull quote');
  await page.getByLabel('Quote *').fill('Engineers, not salespeople.');

  await addComponent(page, 'Call-to-action banner');
  await page.getByLabel('Heading *').last().fill('Ready to start?');
  await page.getByLabel('Label *').last().fill('Contact');
  await page.getByLabel('Link *').last().fill('/contact');

  // Reorder (from the section's ⋯ menu), duplicate, delete (it asks first) and hide.
  await page.getByRole('button', { name: 'More actions for section 2' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(page.getByRole('button', { name: /^1\. Call-to-action banner/ })).toBeVisible();
  await page.getByRole('button', { name: 'Duplicate section 2' }).click();
  await expect(page.getByRole('heading', { name: 'Sections (3 of 40)' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete section 3' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete section' }).click();
  await expect(page.getByRole('heading', { name: 'Sections (2 of 40)' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide section 2' }).click();
  await expect(page.getByText('Hidden', { exact: true }).first()).toBeVisible();

  // Search fields and the SERP preview.
  await page
    .getByLabel('Search description')
    .fill('A page made by the end-to-end tests to check the builder.');
  await expect(page.getByRole('heading', { name: 'Search result preview' })).toBeVisible();

  // The preview tab shows what is in the form on every device, before any save; hidden
  // sections stay out.
  const { tab, frame } = await openDevicePreview(page);
  for (const device of DEVICES) {
    await expect(frame(device).getByText('Ready to start?')).toBeVisible({ timeout: 30_000 });
    await expect(frame(device).getByText('Engineers, not salespeople.')).toHaveCount(0);
  }

  // Typing in the editor updates every device.
  const banner = page.getByRole('button', { name: /^1\. Call-to-action banner/ });
  if ((await banner.getAttribute('aria-expanded')) !== 'true') await banner.click();
  await page.getByLabel('Heading *').first().fill('Ready to begin?');
  for (const device of DEVICES)
    await expect(frame(device).getByText('Ready to begin?')).toBeVisible({ timeout: 30_000 });

  // Pick mode: a click on a section on the phone opens it in the editor.
  await banner.click();
  await expect(banner).toHaveAttribute('aria-expanded', 'false');
  await tab.getByRole('button', { name: 'Pick' }).click();
  await frame('Phone').getByText('Ready to begin?').click();
  await expect(banner).toHaveAttribute('aria-expanded', 'true');

  // Share draft: the editor saves a draft and the tab shows its link.
  await tab.getByRole('button', { name: 'Share draft' }).click();
  await expect(tab.getByRole('textbox', { name: 'Draft link' })).toHaveValue(
    /\/api\/preview\?token=[0-9a-f]{64}&path=/,
    { timeout: 30_000 }
  );
  await tab.close();

  await editor.save(page);
  await expect(page.getByText('Draft saved. Not live yet.')).toBeVisible();
  await expect(editor.status(page)).toHaveText(/Draft/);
});

test('a section with a missing required field is opened and flagged', async ({ page }) => {
  await page.goto('/dashboard/pages');
  await page.getByRole('link', { name: title }).click();
  await editorReady(page);
  await addComponent(page, 'Process steps');
  await editor.save(page);
  await expect(page.getByText(/needs? fixing before this can be saved\./)).toBeVisible();
  await page.getByRole('button', { name: 'Delete section 3' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete section' }).click();
});

test("set a section's design and add a jump-nav, and see them in the device preview", async ({
  page
}) => {
  await page.goto('/dashboard/pages');
  await page.getByRole('link', { name: title }).click();
  await editorReady(page);

  // The banner's Design tab: a dark background, the slim band, a jump-nav label.
  // (The builder reopens the section that was open last; open it only if it is closed.)
  const banner = page.getByRole('button', { name: /^1\. Call-to-action banner/ });
  if ((await banner.getAttribute('aria-expanded')) !== 'true') await banner.click();
  await page.getByRole('tab', { name: 'Design' }).click();
  await page
    .getByRole('group', { name: 'Background' })
    .getByRole('button', { name: 'Dark' })
    .click();
  await page
    .getByRole('group', { name: 'Layout' })
    .getByRole('button', { name: 'Slim band' })
    .click();
  await page.getByLabel('Jump-nav label').fill('Get started');
  // The card's header shows the choices as chips.
  const header = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: /^1\./ }) })
    .locator('> div')
    .first();
  await expect(header.getByText('Dark', { exact: true })).toBeVisible();
  await expect(header.getByText('Slim band', { exact: true })).toBeVisible();
  await expect(header.getByText('# Get started', { exact: true })).toBeVisible();

  // A jump-nav above it lists it.
  await addComponent(page, 'Jump-nav');
  await page.getByRole('button', { name: 'More actions for section 3' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await page.getByRole('button', { name: 'More actions for section 2' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(page.getByRole('button', { name: /^1\. Jump-nav/ })).toBeVisible();

  const { tab, frame } = await openDevicePreview(page);
  for (const device of ['Phone', 'Desktop'] as const) {
    await expect(
      frame(device).locator('.hx-sheet[data-tone="dark"] .hx-cta[data-layout="band"]')
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      frame(device)
        .getByRole('navigation', { name: 'On this page' })
        .getByRole('link', { name: 'Get started' })
    ).toHaveAttribute('href', '#get-started');
  }
  await tab.close();

  await editor.save(page);
  await expect(page.getByText('Draft saved. Not live yet.')).toBeVisible();
});

test('leaving with unsaved changes asks first', async ({ page }) => {
  await page.goto('/dashboard/pages');
  await page.getByRole('link', { name: title }).click();
  await editorReady(page);
  await page.getByLabel('Search description').fill('Changed, not saved.');
  await page.getByRole('link', { name: 'Leads', exact: true }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/dashboard\/pages\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel('Search description')).toHaveValue('Changed, not saved.');

  await page.getByRole('link', { name: 'Leads', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Leave without saving?' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await expect(page).toHaveURL(/\/dashboard\/leads$/);
});

test('publish the page, change its path and keep the old address working', async ({
  page,
  request
}) => {
  test.setTimeout(120_000);
  await page.goto('/dashboard/pages');
  await page.getByRole('link', { name: title }).click();
  await editorReady(page);
  // Publishing the draft remounts the editor: wait for it before typing.
  await editor.remountAfter(page, () => editor.publish(page));
  await expect(editor.status(page)).toHaveText(/^Live$/);

  await page.getByLabel('Path').fill(`${path}-moved`);
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await editor.publish(page);
  // Published once the edit counts as saved (the toast from the first publish may still show).
  await expect(page.getByText('Unsaved changes')).toHaveCount(0, { timeout: 30_000 });

  // The site picks up the redirect "in a moment": at once under `next start` (revalidation), or
  // when its 60 s redirect cache expires under `next dev`.
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3101';
  await expect
    .poll(
      async () => {
        const status = (await request.get(`${site}${path}`, { maxRedirects: 0 })).status();
        return status === 301 || status === 308;
      },
      {
        timeout: 75_000,
        intervals: [2_000, 5_000]
      }
    )
    .toBe(true);
  const res = await request.get(`${site}${path}`, { maxRedirects: 0 });
  expect([301, 308]).toContain(res.status());
  expect(res.headers().location).toContain(`${path}-moved`);

  // Clean up.
  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/pages$/);
});
