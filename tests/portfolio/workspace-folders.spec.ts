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

test('the wallpaper menu fits at the lower edge and creates a folder only once', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await expect(page.locator('#desktop')).toBeVisible();
  await expect(page.getByText('Workspace & Media', { exact: true })).toHaveCount(0);
  const openFolderForm = async () => {
    await page.mouse.click(816, 286, { button: 'right' });
    const menu = page.getByRole('menu', { name: 'Desktop context menu' });
    await expect(menu).toBeInViewport({ ratio: 0.99 });
    await menu.getByRole('menuitem', { name: 'New Folder', exact: true }).click();
    const field = page.getByRole('textbox', { name: 'Folder name' });
    await expect(field).toBeFocused();
    return field;
  };
  const first = await openFolderForm();
  await first.fill(' Studio ');
  await first.press('Enter');
  await expect(first).toHaveCount(0);
  const duplicate = await openFolderForm();
  await duplicate.fill('studio');
  await duplicate.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'already exists' })).toBeVisible();
  await expect(duplicate).toBeFocused();
  await duplicate.press('Escape');
  await expect(duplicate).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Studio', { exact: true })).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('new_folders') || '[]'))).toEqual([
    { id: 'new-folder-studio', name: 'Studio' },
  ]);
});

test('desktop menu keyboard navigation and Settings destinations work without resetting data', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.locator('#desktop')).toBeVisible();
  const menu = page.getByRole('menu', { name: 'Desktop context menu' });
  const showMenu = async () => {
    await page.mouse.click(1284, 625, { button: 'right' });
    await expect(menu).toBeInViewport({ ratio: 0.99 });
  };
  await showMenu();
  await expect(menu.getByRole('menuitem', { name: 'New Folder' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem', { name: 'Clear Session' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await showMenu();
  const icons = menu.getByRole('menuitemcheckbox', { name: 'Show default icons' });
  await expect(icons).not.toBeChecked();
  await icons.click();
  const folder = page.getByText('Workspace & Media', { exact: true }).first();
  await expect(folder).toBeVisible();
  await page.reload();
  await expect(folder).toBeVisible();
  await showMenu();
  await expect(icons).toBeChecked();
  await menu.getByRole('menuitem', { name: 'Display Settings' }).click();
  const settings = page.locator('[id="settings"][data-window-state]');
  await expect(settings.getByRole('heading', { name: 'Display & accessibility', level: 1 })).toBeVisible();
  await showMenu();
  await menu.getByRole('menuitem', { name: 'Change Background' }).click();
  await expect(settings.locator('[data-setting="wallpaper"]')).toBeInViewport();
  await expect(settings.locator('[data-setting="wallpaper"] :focus')).toHaveCount(1);
});
