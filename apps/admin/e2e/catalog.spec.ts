import { expect, test } from '@playwright/test';
import {
  addComponent,
  DEVICES,
  editor,
  editorReady,
  openDevicePreview,
  openEditor,
  pickRef,
  signInAsAdmin
} from './helpers';
import { serviceRequest } from './mcp-helpers';

test.describe.configure({ mode: 'serial' });
const slug = `e2e-${Date.now().toString(36)}`;

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

/** Removes the tag, post and service this run made, and their open drafts, even after a failure. */
test.afterAll(async () => {
  const rows = [
    `/rest/v1/posts?slug=in.(${slug},${slug}-moved)`,
    `/rest/v1/services?slug=eq.${slug}`,
    `/rest/v1/tags?slug=eq.${slug}`
  ];
  const keys: string[] = [];
  for (const path of rows) {
    const res = await serviceRequest(path, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' }
    });
    if (res.status !== 200) throw new Error(`Cleanup ${path} failed: HTTP ${res.status}`);
    keys.push(...(res.body as { id: string }[]).map((row) => row.id));
  }
  if (keys.length === 0) return;
  const drafts = `/rest/v1/publish_queue?entity_key=in.(${keys.join(',')})&status=in.(draft,scheduled)`;
  const res = await serviceRequest(drafts, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' }
  });
  if (res.status !== 204) throw new Error(`Cleanup ${drafts} failed: HTTP ${res.status}`);
});

test('a tag goes through draft and publish', async ({ page }) => {
  await openEditor(page, '/dashboard/catalog/tag/new');
  await page.getByLabel('Name *').fill(`E2E ${slug}`);
  await page.getByLabel('Slug *').fill(slug);
  await editor.publish(page);
  await expect(page.getByText('Published. The site refreshes in a moment.')).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/catalog\/tag\/[0-9a-f-]{36}$/);
});

test('a post can be written with rich text, a tag and the organisation as author', async ({
  page
}) => {
  await openEditor(page, '/dashboard/catalog/post/new');
  await page.getByLabel('Title *').fill('E2E post');
  await page.getByLabel('Slug *').fill(slug);
  await page.getByLabel('Excerpt *').fill('A post written by the end-to-end tests.');
  await expect(page.getByLabel('Author', { exact: true })).toHaveText('The organisation');
  await page.locator('[contenteditable="true"]').first().fill('Hello from the tests.');
  // Each picker (tags, services, industries) has its own searchable "Add" dropdown.
  await pickRef(page, page.getByRole('button', { name: 'Add to tags' }), `E2E ${slug}`);
  await editor.save(page);
  await expect(page.getByText('Draft saved. Not live yet.')).toBeVisible();
  // The first save moves to the post's own address: act on that editor.
  await expect(page).toHaveURL(/\/dashboard\/catalog\/post\/[0-9a-f-]{36}$/);
  await editorReady(page);

  // Changing the slug of a published post warns that the old address redirects.
  // Publishing the first draft remounts the editor: wait for it before typing.
  await editor.remountAfter(page, () => editor.publish(page));
  await expect(editor.status(page)).toHaveText(/^Live$/);
  await page.getByLabel('Slug *').fill(`${slug}-moved`);
  await expect(page.getByText(/The old address keeps working/)).toBeVisible();
});

test('a service is built with sections and previewed on every device before it is saved', async ({
  page
}) => {
  // A service needs a category; the seed has none, so make one.
  await openEditor(page, '/dashboard/catalog/service_category/new');
  await page.getByLabel('Name *').fill(`E2E category ${slug}`);
  await page.getByLabel('Slug *').fill(`${slug}-category`);
  await editor.publish(page);
  await expect(page).toHaveURL(/\/dashboard\/catalog\/service_category\/[0-9a-f-]{36}$/);

  await openEditor(page, '/dashboard/catalog/service/new');
  await page.getByLabel('Title *').fill('E2E service');
  await page.getByLabel('Slug *').fill(slug);
  await pickRef(page, page.getByLabel('Category *'), `E2E category ${slug}`);
  await page.getByLabel('Summary *').fill('A service made by the tests.');
  await addComponent(page, 'Collection list');
  await expect(page.getByRole('heading', { name: 'Sections (1 of 40)' })).toBeVisible();

  // Not saved yet, and still previewed: the tab takes the editor's form.
  const { tab, frame } = await openDevicePreview(page);
  for (const device of DEVICES)
    await expect(frame(device).locator('main')).toBeVisible({ timeout: 30_000 });
  await tab.close();
});
