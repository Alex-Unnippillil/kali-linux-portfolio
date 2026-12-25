import { expect, test } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from '../../data/desktopFolders';

const folder = DEFAULT_DESKTOP_FOLDERS.find(group => group.id === 'desktop-folder-games')!;

test('arcade filters and keyboard navigation open the selected game', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?app=' + folder.id);
  const arcade = page.getByRole('region', { name: folder.title });
  const tiles = arcade.locator('button[title]');
  await expect(tiles).toHaveCount(folder.items.length);
  const search = arcade.getByRole('searchbox');
  await arcade.getByRole('button', { name: 'Tabletop' }).click();
  await expect(arcade.getByTitle('Chess')).toBeVisible();
  await expect(arcade.getByTitle('Snake')).toHaveCount(0);
  await search.fill('snake');
  await expect(arcade.getByText('No matching games')).toBeVisible();
  await arcade.getByRole('button', { name: 'Show all games' }).click();
  await expect(search).toBeFocused();
  await search.press('ArrowDown');
  await expect(tiles.first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tiles.last()).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await search.fill('CONNECT-FOUR');
  await expect(tiles).toHaveCount(1);
  await expect(arcade.getByTitle('Connect Four')).toBeVisible();
  await search.press('Enter');
  await expect(page.locator('[data-window-state][id="connect-four"] .windowMainScreen')).toBeVisible();
  expect(errors).toEqual([]);
});
