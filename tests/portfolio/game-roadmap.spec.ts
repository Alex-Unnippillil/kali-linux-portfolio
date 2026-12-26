import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return !/^https?:$/.test(url.protocol) || url.origin === new URL(baseURL!).origin
      ? route.continue() : route.abort();
  });
});

async function launch(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const app = page.locator(`[id="${id}"][data-window-state] .windowMainScreen`);
  await expect(app).toBeVisible();
  return app;
}

test('Physics Lab retries a missing player without duplicating the canvas or controls', async ({ page }) => {
  // level1.json ships in the bundle. The player is the only external scene asset.
  const asset = '**/apps/phaser_matter/player.svg*';
  await page.route(asset, route => route.abort());
  const app = await launch(page, 'phaser_matter');
  const retry = app.getByRole('button', { name: 'Retry', exact: true });
  await expect(retry).toBeVisible();
  await page.unroute(asset);
  await retry.click();
  await expect(app.locator('canvas')).toHaveCount(1);
  await expect(app.getByRole('button', { name: 'Move left' })).toBeEnabled();
  await expect(retry).toHaveCount(0);
});

test('maze chooser retains its query and selected maze across a run', async ({ page }) => {
  const app = await launch(page, 'pacman');
  const press = (name: string) => app.getByRole('button', { name, exact: true }).click();
  await press('Settings');
  const search = app.getByRole('searchbox', { name: 'Search levels' });
  await search.fill('lab');
  await press('Labyrinth');
  await press('Close settings');
  await press('Start');
  await press('Settings');
  await expect(search).toHaveValue('lab');
  await expect(app.getByRole('button', { name: 'Labyrinth' })).toHaveAttribute('aria-pressed', 'true');
});

test('selected column retains the next free landing cell until another selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await launch(page, 'connect-four');
  const button = (name: string) => app.getByRole('button', { name, exact: true });
  await button('Settings').click();
  await button('2 Players').click();
  if (await button('Confirm move').getAttribute('aria-pressed') !== 'true') await button('Confirm move').click();
  await button('Close settings').click();
  const first = app.getByRole('button', { name: /^Column 1\b/ });
  const second = app.getByRole('button', { name: /^Column 2\b/ });
  await first.click();
  await expect(app.getByLabel('Landing row 6, column 1')).toBeVisible();
  await first.click();
  await expect(app.getByTestId('connect-four-cell-5-0')).toHaveAttribute('data-token', 'red');
  await first.click();
  await second.hover();
  await expect(app.getByLabel('Landing row 5, column 1')).toBeVisible();
  await second.click();
  await expect(app.getByLabel('Landing row 6, column 2')).toBeVisible();
  await expect(app.getByTestId('connect-four-cell-4-0')).toHaveAttribute('data-token', '');
});

test('word search saves only fitting words and explains the exclusion', async ({ page }) => {
  const app = await launch(page, 'word-search');
  await app.getByLabel('Custom list name').fill('Desk');
  await app.getByLabel('Custom list words').fill('brush,abcdefghijk');
  await app.getByRole('button', { name: 'Save List' }).click();
  await expect(app.getByText(/Omitted abcdefghijk.*10 letters/i)).toBeVisible();
  await app.getByLabel('Word list', { exact: true }).selectOption({ label: 'Desk' });
  await expect(app.getByText('BRUSH', { exact: true })).toBeVisible();
  await expect(app.getByText('ABCDEFGHIJK', { exact: true })).toHaveCount(0);
});

test('Reversi legal keyboard move advertises its flip count before placement', async ({ page }) => {
  const app = await launch(page, 'reversi');
  const board = app.getByRole('application');
  await board.focus();
  await board.press('ArrowUp');
  await expect(app.getByText(/D3 flips 1 disc/)).toBeVisible();
  await board.press('Enter');
  await expect(app.getByText('1. You → D3', { exact: true })).toBeVisible();
});

test('hold is locked until the active piece lands', async ({ page }) => {
  const app = await launch(page, 'tetris');
  await expect(app.locator('#hold-label')).toBeVisible();
  await page.keyboard.press('Shift');
  const prompt = app.getByText('Ready after this piece locks');
  await expect(prompt).toBeVisible();
  const hold = app.getByText(/^Hold piece:/);
  const held = await hold.textContent();
  await page.keyboard.press('Shift');
  await expect(hold).toHaveText(held!);
  await page.keyboard.press('Space');
  await expect(prompt).toHaveCount(0);
});

test('Snake verifies the original final cell after changing playback settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('snake:wrap', 'false');
    localStorage.setItem('snake:obstaclesEnabled', 'false');
    localStorage.setItem('snake:baseSpeed', '50');
  });
  const app = await launch(page, 'snake');
  const press = (name: string) => app.getByRole('button', { name, exact: true }).click();
  await expect(app.getByLabel('Snake game board')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(app.getByText('Game Over', { exact: true })).toBeVisible();
  await press('Settings');
  await app.getByLabel('Wrap', { exact: true }).check();
  await app.getByLabel('Base speed', { exact: true }).press('ArrowRight');
  await app.getByLabel('Obstacles', { exact: true }).check();
  await press('Play');
  await press('Close settings');
  await expect(app.getByText(/Replay verified/)).toBeVisible();
});

test('Sokoban warns before a corner push and undo clears the trap', async ({ page }) => {
  const app = await launch(page, 'sokoban');
  await app.getByRole('combobox', { name: 'Level', exact: true }).selectOption('3');
  await app.getByRole('group', { name: 'Warehouse floor' }).focus();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowLeft']) {
    await page.keyboard.press(key);
  }
  await expect(app.getByText(/Deadlock ahead/)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(app.getByText(/A crate is trapped/)).toBeVisible();
  await app.getByRole('button', { name: 'Undo move' }).click();
  await expect(app.getByText(/A crate is trapped/)).toHaveCount(0);
  await expect(app.getByLabel('Crate', { exact: true })).toBeVisible();
});

test('Frogger timer and lives stop on an inactive workspace', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const app = await launch(page, 'frogger');
  await expect(app.getByRole('button', { name: 'Hop up' })).toBeVisible();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1500)));
  await app.getByRole('button', { name: 'Hop up' }).click();
  await page.clock.runFor(1100);
  const time = app.getByText(/^\d+s$/);
  const lives = app.getByText(/^Lives:/).first();
  const before = [await time.textContent(), await lives.textContent()];
  await page.getByRole('button', { name: /^Workspace 2\b/ }).click();
  await page.clock.runFor(10000);
  await page.getByRole('button', { name: /^Workspace 1\b/ }).click();
  await expect(app).toBeVisible();
  expect([await time.textContent(), await lives.textContent()]).toEqual(before);
  await page.clock.resume();
});
