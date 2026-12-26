import { expectGameReady } from '../game-cue';
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from '../../data/desktopFolders';

const folder = DEFAULT_DESKTOP_FOLDERS.find(group => group.id === 'desktop-folder-games')!;

test('maximized arcade shows every game with its own cover from laptop to 4K', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/apps');
  const catalog = page.locator('#app-grid a[data-app-id]');
  const launcher = page.locator(`#app-grid a[data-app-id="${folder.id}"]`);
  await expect(launcher).toBeVisible();
  const titles = await catalog.evaluateAll(links => Object.fromEntries(links.map(link =>
    [link.getAttribute('data-app-id'), link.getAttribute('aria-label')],
  )));
  const expected = Object.fromEntries(folder.items.map(id => [titles[id], `/games/arcade/${id}.webp`]));
  await launcher.click();
  const frame = page.locator(`[id="${folder.id}"][data-window-state]`);
  const arcade = frame.getByRole('region', { name: folder.title });
  await frame.getByRole('button', { name: 'Window maximize', exact: true }).click();
  await expect(frame).toHaveAttribute('data-window-state', 'maximized');
  const games = arcade.locator('button[title]');
  await expect(games).toHaveCount(folder.items.length);
  // The fallback icon is clickable too. Check each decoded image against the
  // catalog name so swapped covers and unsuccessful downloads fail the check.
  await expect.poll(() => games.evaluateAll(tiles => Object.fromEntries(tiles.map(tile => {
    const img = tile.querySelector('img');
    const ready = img?.complete && img.naturalWidth === 544 && img.naturalHeight === 320;
    return [tile.getAttribute('title'), ready ? new URL(img.currentSrc).pathname : null];
  })))).toEqual(expected);

  for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => arcade.evaluate(region => {
      const bounds = region.getBoundingClientRect();
      const top = region.querySelector('header')!.getBoundingClientRect().bottom;
      if (bounds.width < window.innerWidth - 20) return ['Window still resizing'];
      return Array.from(region.querySelectorAll('button[title]')).filter(tile => {
        const box = tile.getBoundingClientRect();
        return box.top < top - 1 || box.bottom > bounds.bottom + 1 ||
          box.left < bounds.left - 1 || box.right > bounds.right + 1;
      }).map(tile => tile.getAttribute('title'));
    }), { message: `All covers in view at ${width} × ${height}` }).toEqual([]);
  }
});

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
  await expectGameReady(game);
  return game;
}

test('Help is opt-in and can be closed by keyboard or button without trapping play', async ({ page }) => {
  const game = await enterGame(page, 'lane-runner');
  const help = game.getByRole('dialog', { name: /help/i });
  const open = game.getByRole('button', { name: 'Help', exact: true });
  await open.click();
  await expect(help).toBeVisible();
  // Play remains mounted to retain the run. Its container must block input.
  await expect(game.locator('[inert]').getByRole('button', { name: 'Play', exact: true, includeHidden: true })).toHaveCount(1);
  await expect(help.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expectGameReady(game);
  await open.click();
  await help.getByRole('button', { name: 'Close', exact: true }).click();
  await expectGameReady(game);
  await game.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game.getByText(/Score: [1-9]/)).toBeVisible();
});

test('Frogger waits for a hop and keeps the theme and difficulty across restarts', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const game = await enterGame(page, 'frogger');
  const press = (name: string) => game.getByRole('button', { name, exact: true }).click();
  await press('Settings');
  await press('Easy');
  await game.getByRole('combobox', { name: 'Theme', exact: true }).selectOption('spring');
  await press('Close settings');
  await press('Restart');
  await expect(game.getByText('72s')).toBeVisible();
  // A slow runner may miss the one-second label between polls. Advance
  // animation frames explicitly and verify that idle time costs no life.
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 5000));
  await page.clock.runFor(1200);
  await expect(game.getByText('72s')).toBeVisible();
  await press('Hop up');
  await expect(game.getByText('Score: 10', { exact: true })).toBeVisible();
  await page.clock.runFor(1100);
  await expect(game.getByText('71s')).toBeVisible();
  await page.clock.resume();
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

test('the glider banks on a turn and the interceptor renders when a round starts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: [CanvasImageSource, ...number[]]) {
      const sprite = args[0];
      if (sprite instanceof HTMLImageElement) {
        const name = sprite.src.match(/\/(glider-\d|interceptor)\.webp$/)?.[1];
        if (name && !this.canvas.hasAttribute('data-drew-' + name)) {
          this.canvas.setAttribute('data-drew-' + name, 'true');
        }
      }
      return Reflect.apply(draw, this, args);
    };
  });
  const runner = await enterGame(page, 'lane-runner');
  const glider = runner.getByLabel('Lane Runner game canvas');
  await expect(glider).toHaveAttribute('data-drew-glider-2', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(glider).toHaveAttribute('data-drew-glider-4', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(glider).toHaveAttribute('data-drew-glider-0', 'true');
  const space = await enterGame(page, 'asteroids');
  await space.getByRole('button', { name: 'Novice', exact: true }).click();
  await expect(space.locator('canvas[data-drew-interceptor]')).toBeVisible();
});
