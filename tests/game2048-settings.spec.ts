import { expectGameReady } from './game-cue';
import { expect, test } from '@playwright/test';

test.describe('2048 touch controls', () => {
  test.use({ hasTouch: true });
  test('2048 accepts the first move before a slow daily record arrives', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const day = new Date().toISOString().slice(0, 10);
      localStorage.setItem('2048-seed', JSON.stringify(day));
      localStorage.setItem('2048-board', JSON.stringify([
        [2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
      ]));
      const file = new Promise<File>(resolve => {
        window.addEventListener('deliver-daily-record', () => {
          resolve(new File([JSON.stringify({ [day]: 256 })], '2048-best.json'));
        }, { once: true });
      });
      Object.defineProperty(navigator, 'storage', { configurable: true, value: {
        getDirectory: async () => ({
          getFileHandle: async (name: string) => {
            if (name !== '2048-best.json') throw new DOMException('Not found', 'NotFoundError');
            return { getFile: () => {
              sessionStorage.setItem('record-requested', 'yes');
              return file;
            } };
          },
        }),
      } });
    });
    await page.goto('/?app=2048');
    const app = page.locator('[data-window-state][id="2048"]');
    await expectGameReady(app);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('record-requested'))).toBe('yes');
    const first = app.getByRole('gridcell').first();
    await expect(first).toHaveAttribute('data-value', '2');
    await app.getByRole('button', { name: 'Move left', exact: true }).tap();
    await expect(first).toHaveAttribute('data-value', '4');
    await page.evaluate(() => window.dispatchEvent(new Event('deliver-daily-record')));
    await expect(app.getByText('Daily record: tile 256', { exact: true })).toBeAttached();
    await expect(first).toHaveAttribute('data-value', '4');
  });

  for (const [width, height] of [[320, 568], [390, 844]]) {
    test(`a swipe alternative and Undo fit with the board at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => {
        localStorage.setItem('2048-seed', JSON.stringify(new Date().toISOString().slice(0, 10)));
        localStorage.setItem('2048-board', JSON.stringify([
          [2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
        ]));
      });
      await page.goto('/?app=2048');
      const game = page.locator('[data-window-state][id="2048"]');
      await expectGameReady(game);
      const grid = game.getByRole('grid', { name: '2048 board' });
      const pad = game.getByRole('group', { name: 'Move tiles' });
      const undo = game.getByRole('button', { name: 'Undo last move' });
      await expect(grid).toBeInViewport({ ratio: 0.999 });
      await expect(pad).toBeInViewport({ ratio: 0.999 });
      await expect(undo).toBeInViewport({ ratio: 0.999 });
      await pad.getByRole('button', { name: 'Move left' }).tap();
      await expect(grid.getByRole('gridcell').first()).toHaveAttribute('data-value', '4');
      await undo.tap();
      await expect(grid.locator('[data-value="2"]')).toHaveCount(2);
      const shell = game.locator('.game-shell');
      await shell.getByRole('button', { name: 'Settings', exact: true }).tap();
      await expect(shell.getByRole('combobox', { name: /speed/i })).toBeVisible();
      await expect(shell.getByRole('button', { name: 'Export Settings' })).toBeVisible();
    });
  }
});

test('2048 keeps all sixteen cells in view when the window and toolbar change size', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/?app=2048');
  const game = page.locator('[data-window-state][id="2048"]');
  await expectGameReady(game);
  const board = game.getByRole('grid', { name: '2048 board' });
  await expect(board.getByRole('gridcell')).toHaveCount(16);
  for (const size of [
    { width: 1366, height: 768 }, { width: 390, height: 844 },
    { width: 768, height: 1024 }, { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(size);
    await expect(board).toBeInViewport({ ratio: 0.999 });
    await expect(board.getByRole('gridcell').last()).toBeInViewport({ ratio: 0.999 });
  }
});

test('2048 transfers real preferences and rejects an invalid file without altering play', async ({ page }) => {
  await page.goto('/?app=2048');
  const game = page.locator('[data-window-state][id="2048"]');
  await expectGameReady(game);
  const shell = game.locator('.game-shell');
  const press = (name: string) => shell.getByRole('button', { name, exact: true }).click();
  await press('Settings');
  const hard = shell.getByLabel('Toggle hard mode');
  const skin = shell.getByLabel('Skin');
  await hard.check();
  await skin.selectOption('neon');
  await shell.getByRole('combobox', { name: /speed/i }).selectOption('2');
  await shell.getByRole('button', { name: /^Mute/ }).click();
  const waiting = page.waitForEvent('download');
  await press('Export Settings');
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('2048-settings.json');
  await hard.uncheck();
  await skin.selectOption('classic');
  await shell.getByRole('combobox', { name: /speed/i }).selectOption('1');
  await shell.getByRole('button', { name: /^Unmute/ }).click();
  const file = shell.getByLabel('Import settings file');
  await file.setInputFiles(await download.path());
  await expect(hard).toBeChecked();
  await expect(skin).toHaveValue('neon');
  await expect(shell.getByRole('combobox', { name: /speed/i })).toHaveValue('2');
  await expect(shell.getByRole('button', { name: /^Unmute/ })).toBeVisible();
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('null') });
  await expect(shell.getByRole('alert')).toContainText(/settings/i);
  await expect(hard).toBeChecked();
  await expect(skin).toHaveValue('neon');
  await expect(shell.getByText(/Moves: 0/).first()).toBeVisible();
});

test('2048 celebrations stay inside the board and stop on pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    localStorage.setItem('2048-seed', JSON.stringify(new Date().toISOString().slice(0, 10)));
    localStorage.setItem('2048-board', JSON.stringify([[2, 2, 0, 0], [2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]));
  });
  await page.goto('/?app=2048');
  const game = page.locator('[data-window-state][id="2048"]');
  await expectGameReady(game);
  await expect(game.locator('[data-value="2"]')).toHaveCount(4);
  await page.keyboard.press('ArrowLeft');
  const effect = game.locator('[data-board-celebration]');
  await expect(effect).toBeVisible();
  const cells = game.getByRole('gridcell');
  await expect(cells.nth(0)).toHaveAttribute('data-value', '4');
  await expect(cells.nth(4)).toHaveAttribute('data-value', '4');
  await game.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(effect).toHaveCount(0);
  await expect(game.getByRole('button', { name: 'Resume', exact: true })).toBeInViewport();
});
