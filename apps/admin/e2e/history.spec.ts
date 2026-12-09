import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, editor, openEditor, signInAsAdmin } from './helpers';
import { deleteContent, serviceRequest, supabaseRequest, userAccessToken } from './mcp-helpers';

/*
 * Versioning in the admin: an item's History panel (compare, restore as draft, restore and
 * publish), Changes → Recently deleted, reverting a changeset, and media delete/restore with its
 * file moving to the archive and back. Every run uses its own names and removes what it made.
 */

// These specs create and change content, so they run one after another.
test.describe.configure({ mode: 'serial' });

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const created = {
  pages: [] as string[],
  faqs: [] as string[],
  mediaAlt: `E2E history pixel ${run}`
};

// A 1×1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test.beforeEach(async ({ page }) => {
  await signInAsAdmin(page);
});

test.afterAll(async () => {
  await deleteContent(created);
  // The test image, wherever its file ended up.
  const media = await serviceRequest(
    `/rest/v1/media?alt=eq.${encodeURIComponent(created.mediaAlt)}&select=id,path`
  );
  for (const row of (media.body as { id: string; path: string }[] | null) ?? []) {
    for (const bucket of ['media', 'media-archive']) {
      await serviceRequest(`/storage/v1/object/${bucket}`, {
        method: 'DELETE',
        body: { prefixes: [row.path] }
      });
    }
    await serviceRequest(`/rest/v1/media?id=eq.${row.id}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
  }
});

/** The editor shows the item live with no open draft. */
async function expectLive(page: Page) {
  await expect(editor.status(page)).toHaveText(/^Live$/);
  // Saved and remounted: no edits left over.
  await expect(page.getByText('Unsaved changes')).toHaveCount(0);
}

/** The History panel under an editor, opened. */
async function openHistory(page: Page) {
  const panel = page.locator('details').filter({
    has: page.locator('summary', { hasText: /^History/ })
  });
  // The editor may not remount between checks (it keeps the panel open), so only open it if shut.
  if (!(await panel.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await panel.locator('summary').click();
  }
  // It reloads its list after each save or restore.
  await expect(panel.getByRole('listitem').nth(1)).toBeVisible({ timeout: 30_000 });
  return panel;
}

/** Compares the oldest version with the newest and returns the dialog. */
async function compareOldest(page: Page) {
  const panel = await openHistory(page);
  await panel.getByRole('listitem').last().getByRole('button', { name: 'Compare' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: /^Compare v\d+ with v\d+$/ })).toBeVisible();
  return dialog;
}

test('a page: compare two versions, restore the old one as a draft, then live', async ({
  page
}) => {
  const first = `E2E history ${run}`;
  const second = `E2E history ${run} renamed`;

  await page.goto('/dashboard/pages');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByLabel('Title').fill(first);
  await page.getByLabel('Path').fill(`/e2e-history-${run}`);
  await page.getByRole('button', { name: 'Create page' }).click();
  await expect(page).toHaveURL(/\/dashboard\/pages\/[0-9a-f-]{36}$/);
  created.pages.push(page.url().split('/').pop()!);

  await editor.publish(page);
  await expect(page.getByText('Published. The site refreshes in a moment.')).toBeVisible();
  // Publishing the first draft remounts the editor (its key moves from the draft to "live"):
  // type only once the remounted editor shows the live state, or the remount resets the field.
  await expectLive(page);
  await expect(page.getByLabel('Page title')).toHaveValue(first);
  await page.getByLabel('Page title').fill(second);
  await editor.publish(page);
  await expect(page.getByText('Published. The site refreshes in a moment.').last()).toBeVisible();
  await expectLive(page);
  // What the server saved, not what the field still holds.
  await page.reload();
  await expect(page.getByLabel('Page title')).toHaveValue(second);

  // The oldest version against the newest: the title changed, named as the editor names it.
  let dialog = await compareOldest(page);
  const titleRow = dialog.getByRole('row').filter({ hasText: 'Page title' });
  await expect(titleRow).toBeVisible();
  await expect(titleRow.getByText(first, { exact: true })).toBeVisible();
  await expect(titleRow.getByText(second, { exact: true })).toBeVisible();
  await expect(titleRow.getByText('Changed')).toBeVisible();

  // Restore it as a draft: the editor reloads with the old title; the site keeps the new one.
  // Restoring reloads the editor with the old values: wait for the new one before going on.
  await editor.remountAfter(page, () =>
    dialog.getByRole('button', { name: /^Restore v\d+ as draft$/ }).click()
  );
  await expect(page.getByLabel('Page title')).toHaveValue(first);
  await expect(editor.status(page)).toHaveText(/Unpublished changes/);

  // Then restore it live (publishing asks first).
  dialog = await compareOldest(page);
  await dialog.getByRole('button', { name: /^Restore v\d+ and publish$/ }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm.getByText(/replaces what is live/)).toBeVisible();
  await editor.remountAfter(page, () => confirm.getByRole('button', { name: 'Publish' }).click());
  // The draft already shows the old title, so wait for the reloaded, live editor first.
  await expectLive(page);
  await expect(page.getByLabel('Page title')).toHaveValue(first);

  // The panel shows the restore, with where it came from.
  const panel = await openHistory(page);
  await expect(panel.getByRole('listitem').first()).toContainText(/Restored|Published/);

  // Clean up.
  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/pages$/);
});

test('a deleted FAQ comes back from Changes → Recently deleted', async ({ page }) => {
  const question = `E2E deleted question ${run}?`;
  await openEditor(page, '/dashboard/content/faq/new');
  await page.getByLabel('Question *').fill(question);
  await page.getByLabel('Answer *').fill('Yes, and it can be restored.');
  await editor.publish(page);
  await expect(page).toHaveURL(/\/dashboard\/content\/faq\/[0-9a-f-]{36}$/);
  created.faqs.push(page.url().split('/').pop()!);

  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/content\/faq$/);
  await expect(page.getByRole('link', { name: question })).toHaveCount(0);

  await page.goto('/dashboard/changes');
  const deleted = page.getByRole('region', { name: 'Recently deleted' });
  const row = deleted.getByRole('row').filter({ hasText: question });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Restore and publish' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Restored and published.')).toBeVisible();
  await expect(deleted.getByRole('row').filter({ hasText: question })).toHaveCount(0);

  await page.goto('/dashboard/content/faq');
  await page.getByRole('link', { name: question }).click();

  // Clean up.
  await editor.delete(page);
  await expect(page).toHaveURL(/\/dashboard\/content\/faq$/);
});

test('a changeset is reverted from the Changes page', async ({ page }) => {
  // Two FAQs created in one changeset, by the admin through the database (as an agent would).
  const token = await userAccessToken(ADMIN);
  const rpc = async (fn: string, body: Record<string, unknown>) => {
    const res = await supabaseRequest(`/rest/v1/rpc/${fn}`, token, { method: 'POST', body });
    expect(res.status, `${fn}: ${JSON.stringify(res.body)}`).toBeLessThan(300);
    return res.body;
  };
  const title = `E2E changeset ${run}`;
  const changesetId = (await rpc('begin_changeset', { p_title: title })) as string;
  const questions = [`E2E changeset question A ${run}?`, `E2E changeset question B ${run}?`];
  for (const question of questions) {
    const id = randomUUID();
    created.faqs.push(id);
    const queueId = await rpc('save_draft', {
      p_entity_type: 'faq',
      p_entity_key: id,
      p_payload: { question, answer: 'Made in a changeset.', sort: 0, published: true },
      p_action: 'upsert',
      p_label: `Question: ${question}`,
      p_changeset_id: changesetId
    });
    await rpc('apply_publish', { p_queue_id: queueId, p_changeset_id: changesetId });
  }
  await rpc('close_changeset', { p_id: changesetId });

  await page.goto('/dashboard/changes');
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/changes/${changesetId}$`));
  await expect(page.getByText('2 items')).toBeVisible();
  for (const question of questions) {
    const card = page.getByRole('listitem').filter({ hasText: `Question: ${question}` });
    await expect(card.getByText('Before · Did not exist')).toBeVisible();
    await expect(card.getByRole('row').filter({ hasText: 'Question' }).first()).toBeVisible();
    await expect(card.getByText(question, { exact: true }).first()).toBeVisible();
  }

  await page.getByRole('button', { name: 'Revert and publish' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish' }).click();

  // The revert is a changeset of its own, linked both ways.
  await expect(page.getByRole('heading', { name: `Revert: ${title}` })).toBeVisible();
  await page.getByRole('link', { name: 'See the changeset this reverts' }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/changes/${changesetId}$`));
  await expect(page.getByText('Reverted', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'See the revert' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Revert and publish' })).toHaveCount(0);

  // Both FAQs it created are gone again.
  const left = await serviceRequest(
    `/rest/v1/faqs?id=in.(${created.faqs.slice(-2).join(',')})&select=id`
  );
  expect(left.body).toEqual([]);
});

test('a deleted image is archived and comes back, file included', async ({ page, request }) => {
  await page.goto('/dashboard/media');
  await page.getByRole('button', { name: 'Upload image' }).click();
  const upload = page.getByRole('dialog');
  await upload
    .getByLabel('Image')
    .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: PNG });
  await upload.getByLabel('Alt text *').fill(created.mediaAlt);
  await upload.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByText('Image added to the library.')).toBeVisible();

  const card = page.getByRole('listitem').filter({ hasText: created.mediaAlt });
  const src = await card.locator('img').getAttribute('src');
  if (!src) throw new Error('The uploaded image has no URL.');
  const path = decodeURIComponent(src.split('/storage/v1/object/public/media/')[1] ?? '');
  expect(path).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
  const fresh = () => `${src}?t=${Date.now()}`;
  expect((await request.get(fresh())).status()).toBe(200);

  await card.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(/^Image deleted\./)).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: created.mediaAlt })).toHaveCount(0);
  // The file left the public bucket.
  expect((await request.get(fresh())).status()).not.toBe(200);

  await page.goto('/dashboard/changes');
  const row = page
    .getByRole('region', { name: 'Recently deleted' })
    .getByRole('row')
    .filter({ hasText: created.mediaAlt });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Image restored.')).toBeVisible();

  // Back in the library, and the public URL serves the file again.
  expect((await request.get(fresh())).status()).toBe(200);
  await page.goto('/dashboard/media');
  await expect(page.getByRole('listitem').filter({ hasText: created.mediaAlt })).toHaveCount(1);
});
