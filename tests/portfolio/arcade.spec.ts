import { expect, test, type Page } from '@playwright/test';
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

async function enterGame(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const game = page.locator('[data-window-state][id="' + id + '"] .windowMainScreen');
  await game.getByRole('dialog', { name: /Help/i }).getByRole('button', { name: 'Close', exact: true }).click();
  return game;
}

test('Frogger waits for a hop and keeps the theme and difficulty across restarts', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const game = await enterGame(page, 'frogger');
  const press = (name: string) => game.getByRole('button', { name, exact: true }).click();
  await press('Settings');
  await press('Easy');
  await game.getByRole('combobox', { name: 'Theme', exact: true }).selectOption('spring');
  await press('Close settings');
  await press('Restart');
  await expect(game.getByText('72s')).toBeVisible();
  await press('Hop up');
  await expect(game.getByText('Score: 10', { exact: true })).toBeVisible();
  await expect(game.getByText('71s')).toBeVisible();
  await press('Settings');
  await expect(game.getByRole('combobox', { name: 'Theme', exact: true })).toHaveValue('spring');
  await press('Close settings');
  await page.reload();
  await expect(game.getByText('72s')).toBeVisible();
});

test('a flight starts on the field, ends and can be replayed without duplicate input', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const game = await enterGame(page, 'flappy-bird');
  await expect(game.getByRole('button', { name: 'Start', exact: true })).toBeInViewport();
  await game.getByRole('button', { name: 'Flap', exact: true }).click();
  await expect(game.getByText('Game Over', { exact: true })).toBeVisible();
  await game.getByRole('button', { name: 'Replay Last' }).click();
  await expect(game.getByText('Game Over', { exact: true })).toHaveCount(0);
  await expect(game.getByRole('button', { name: 'Play Again' })).toBeInViewport();
  await game.getByRole('button', { name: 'Play Again' }).click();
  await expect(game.getByText('Get Ready', { exact: true })).toBeVisible();
});

for (const id of ['frogger', 'tower-defense']) {
  test(id + ' has a playable field on its direct route', async ({ page }) => {
    await page.goto('/apps/' + id);
    const game = page.locator('#application-content > [data-game-viewport]');
    await expect(game.getByRole('group', { name: 'Game controls', includeHidden: true })).toHaveCount(1);
    const field = game.locator('canvas').first();
    await expect(field).toBeInViewport();
    await expect.poll(async () => field.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(160);
  });
}

test('maze search, board selection, swipe start and pause work in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const game = await enterGame(page, 'pacman');
  const press = (name: string) => game.getByRole('button', { name, exact: true }).click();
  const select = game.getByRole('combobox', { name: 'Select level' });
  await expect(select.locator('option')).toHaveCount(6);
  await press('Settings');
  const search = game.getByRole('searchbox', { name: 'Search levels' });
  await search.fill('zzz');
  await expect(game.getByText('No matching levels')).toBeVisible();
  await search.fill('lab');
  await press('Labyrinth');
  await press('Close settings');
  await expect(select).toHaveValue('3');
  await select.selectOption({ label: 'Classic' });
  const canvas = game.getByRole('img', { name: 'Pacman playfield' });
  const rect = (await canvas.boundingBox())!;
  await page.mouse.move(rect.x + 20, rect.y + 50);
  await page.mouse.down();
  await page.mouse.move(rect.x + 110, rect.y + 50);
  await page.mouse.up();
  await expect(game.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
  await expect(game.getByText(/^Score: [1-9]/)).toBeVisible();
  await press('Pause');
  await press('Resume');
  await press('Move down');
  await expect(canvas).toBeInViewport();
});

for (const id of ['flappy-bird', 'frogger', 'pacman']) {
  test(id + ' keeps the field inside a short desktop window before interaction', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const game = await enterGame(page, id);
    const field = game.locator('canvas').first();
    await expect(field).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => game.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      const canvas = node.querySelector('canvas')!.getBoundingClientRect();
      return canvas.height > 100 && canvas.left >= bounds.left - 1
        && canvas.right <= bounds.right + 1 && canvas.top >= bounds.top - 1
        && canvas.bottom <= bounds.bottom + 1;
    })).toBe(true);
  });
}
