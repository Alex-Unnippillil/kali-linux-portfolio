import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, id: string) {
  await page.goto('/?app=' + id);
  return page.locator('[id="' + id + '"][data-window-state] .windowMainScreen');
}

test.use({ viewport: { width: 390, height: 844 } });

test('a missing task can be found by clearing all filters together', async ({ page }) => {
  const app = await open(page, 'todoist');
  const quick = app.getByLabel('Quick add');
  await quick.fill('Outline release');
  await quick.press('Enter');
  await app.getByLabel('Toggle completion').check();
  await expect(app.getByLabel('Project progress')).toHaveAttribute('value', '1');
  await app.getByLabel('Search tasks').fill('other');
  await app.getByLabel('Filter by status').selectOption('active');
  await expect(app.getByText('No matching tasks')).toBeVisible();
  await app.getByRole('button', { name: 'Clear filters' }).click();
  await expect(app.getByLabel('Toggle completion')).toBeChecked();
  await expect(app.getByLabel('Search tasks')).toHaveValue('');
});

test('the locally selected note can be recovered after deletion', async ({ page }) => {
  const app = await open(page, 'notepad');
  await app.getByRole('button', { name: 'New', exact: true }).click();
  await expect(app.getByLabel('Note title')).toBeFocused();
  await app.getByLabel('Note title').fill('Sprint');
  await app.getByLabel('Note content').fill('Plan');
  await app.getByRole('button', { name: 'Delete', exact: true }).click();
  await app.getByRole('button', { name: 'Undo delete' }).click();
  await page.reload();
  await expect(app.getByLabel('Note content')).toHaveValue('Plan');
});

test('new sticky notes focus the editor and do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const app = await open(page, 'sticky_notes');
  const add = app.getByRole('button', { name: 'Add Note' });
  await add.click();
  const notes = app.getByLabel('Note text');
  await notes.first().fill('One');
  await add.click();
  await expect(notes).toHaveCount(2);
  await expect(notes.last()).toBeFocused();
  const [a, b] = await Promise.all([notes.first().boundingBox(), notes.last().boundingBox()]);
  expect(a!.x + a!.width <= b!.x || a!.y + a!.height <= b!.y).toBe(true);
});

test('contact gives feedback without sending anything', async ({ page }) => {
  const app = await open(page, 'contact');
  await app.getByLabel('Message', { exact: true }).fill('Local');
  await expect(app.getByText('5 / 1000')).toBeVisible();
  await expect(app.getByRole('link', { name: 'Email Alex' })).toHaveAttribute('href', /^mailto:/);
});

test('clear a Trash search and recover focus', async ({ page }) => {
  await page.goto('/?app=about');
  const about = page.locator('#about[data-window-state]');
  await about.getByRole('button', { name: 'Window close', exact: true }).click();
  await expect(about).toHaveCount(0);
  const app = await open(page, 'trash');
  const search = app.getByLabel('Search trash items');
  await search.fill('none here');
  await app.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
});
