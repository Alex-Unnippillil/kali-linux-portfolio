import { expect, test } from '@playwright/test';

test('a saved custom folder keeps its shortcuts and opens them after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#desktop')).toBeVisible();
  const saved = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('desktop_folder_contents') || '{}'),
  );
  await expect.poll(saved).toHaveProperty('desktop-folder-utilities');
  // Move existing entries so the same shortcut cannot silently return to its
  // default collection during hydration. Use the exact persisted item shape.
  await page.evaluate(() => {
    const contents = JSON.parse(localStorage.getItem('desktop_folder_contents') || '{}');
    const take = (collection: string, id: string) => {
      const index = contents[collection].findIndex((item: { id: string }) => item.id === id);
      if (index === -1) throw new Error('Missing shortcut ' + id);
      return contents[collection].splice(index, 1)[0];
    };
    contents['new-folder-example'] = [
      take('desktop-folder-utilities', 'calculator'),
      take('desktop-folder-games', '2048'),
    ];
    localStorage.setItem('new_folders', JSON.stringify([{ id: 'new-folder-example', name: 'Example' }]));
    localStorage.setItem('desktop_folder_contents', JSON.stringify(contents));
  });
  const expected = await saved();
  await page.reload();
  const shortcut = page.getByText('Example', { exact: true }).first();
  await expect(shortcut).toBeVisible();
  expect(await saved()).toEqual(expected);
  await shortcut.dblclick();
  const folder = page.locator('[id="new-folder-example"][data-window-state]');
  await expect(folder).toBeVisible();
  await expect(folder.getByTitle('2048', { exact: true })).toBeVisible();
  const calculator = folder.getByTitle('Calculator', { exact: true });
  await expect(calculator).toBeVisible();
  await folder.getByRole('searchbox').fill('calc');
  await expect(folder.getByTitle('2048', { exact: true })).toHaveCount(0);
  await calculator.click();
  const app = page.locator('[id="calculator"][data-window-state]');
  await expect(app).toBeVisible();
  await app.getByRole('button', { name: 'Window close', exact: true }).click();
  await expect(app).toHaveCount(0);
  await folder.getByRole('button', { name: 'Window close', exact: true }).click();
  await expect(folder).toHaveCount(0);
  await shortcut.dblclick();
  await expect(folder.getByTitle('2048', { exact: true })).toBeVisible();
  expect(await saved()).toEqual(expected);
  expect(errors).toEqual([]);
});
