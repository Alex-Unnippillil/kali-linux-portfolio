import { expect, test } from '@playwright/test';

test('Todoist uses the selected project and restores a deleted task on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=todoist');
  const app = page.getByRole('region', { name: 'Tasks', exact: true });
  const button = (name: string) => app.getByRole('button', { name, exact: true });
  await button('Someday').click();
  await expect(button('Someday')).toHaveAttribute('aria-pressed', 'true');
  const add = app.getByLabel('Quick add');
  await add.fill('Paint tomorrow');
  await add.press('Enter');
  await expect(app.getByRole('list', { name: 'Someday' })).toContainText('Paint');
  await button('Due later').click();
  await expect(button('Due later')).toHaveAttribute('aria-pressed', 'true');
  await button('Delete Paint').click();
  await expect(app.getByRole('listitem')).toHaveCount(0);
  await button('Undo delete').click();
  await expect(app.getByRole('listitem')).toContainText('Paint');
  await button('Board').click();
  await expect(app.getByRole('list', { name: 'Someday' })).toContainText('Paint');
  expect(await app.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});

for (const format of ['CSV', 'JSON']) {
  test(`Todoist ${format} download restores completed work in its original group`, async ({ page }) => {
    const task = { id: 11, title: 'Café, "review"\npart 2', completed: true, priority: 'high', due: '2027-01-05' };
    await page.goto('/?app=todoist');
    const app = page.locator('#todoist[data-window-state]');
    const upload = app.getByLabel('Import JSON');
    await upload.setInputFiles({
      name: 'seed.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ Upcoming: [task] })),
    });
    const list = app.getByRole('list', { name: 'Upcoming', exact: true });
    await expect(list.getByRole('checkbox')).toBeChecked();
    const waiting = page.waitForEvent('download');
    await app.getByRole('button', { name: format === 'CSV' ? 'Export CSV' : 'Export', exact: true }).click();
    const file = await waiting;
    expect(file.suggestedFilename()).toBe('tasks.' + format.toLowerCase());
    const path = await file.path();
    // Start with a clean list in this isolated test context.
    await page.evaluate(() => localStorage.removeItem('portfolio-tasks'));
    await page.reload();
    await expect(app.getByLabel('Quick add')).toBeVisible();
    await expect(app.getByRole('checkbox')).toHaveCount(0);
    await app.getByLabel('Import ' + format).setInputFiles(path);
    if (format === 'CSV') await app.getByRole('button',{name:'Import new tasks'}).click();
    await expect(list.getByRole('checkbox')).toBeChecked();
    await expect(app.getByRole('listitem')).toHaveCount(1);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('portfolio-tasks')!));
    expect(saved.Upcoming).toEqual([{ ...task, id: expect.anything() }]);
    await page.reload();
    await expect(list.getByRole('checkbox')).toBeChecked();
  });
}

test('Todoist rejects an incomplete CSV without appending a partial row', async ({ page }) => {
  await page.goto('/?app=todoist');
  const app = page.locator('#todoist[data-window-state]');
  const quick = app.getByLabel('Quick add');
  await quick.fill('Keep this');
  await quick.press('Enter');
  await app.getByLabel('Import CSV').setInputFiles({
    name: 'broken.csv', mimeType: 'text/csv', buffer: Buffer.from('title,priority\nValid,low\n"unfinished,high'),
  });
  await expect(app.getByText(/Invalid CSV/)).toBeVisible();
  await expect(app.getByRole('listitem')).toHaveCount(1);
  await expect(app.getByRole('listitem').getByText('Keep this', { exact: true })).toBeVisible();
});
