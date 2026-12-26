import { expect, test, type Page } from '@playwright/test';
import { expectGameReady } from '../game-cue';

async function changeKey(page: Page, id: string, key: string, next: string) {
  await page.goto('/?app=' + id);
  const game = page.locator('[data-window-state][id="' + id + '"] .windowMainScreen');
  await expectGameReady(game);
  await game.getByRole('button', { name: 'Help', exact: true }).click();
  const guide = game.getByRole('dialog', { name: /help/i });
  await guide.getByText('Customize keys').click();
  await guide.getByRole('button', { name: key, exact: true }).click();
  await page.keyboard.press(next);
  await guide.getByRole('button', { name: 'Close' }).click();
  await expectGameReady(game);
  return game;
}

test('Asteroids intro and toolbar both use the custom fire key', async ({ page }) => {
  const game = await changeKey(page, 'asteroids', 'Space', 'f');
  await expect(game.locator('[data-game-cue]')).toContainText('F Fire');
  await expect(game.getByText(/Hold F to fire/i)).toBeVisible();
});

test('Lane Runner swapping steering and restart removes the old restart shortcut', async ({ page }) => {
  const game = await changeKey(page, 'lane-runner', 'ArrowLeft', 'r');
  await expect(game.locator('[data-game-cue]')).toContainText('R');
  await page.keyboard.press('r');
  await expect(game.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0);
});

test('Space Invaders honors swapped fire and pause without firing modified keys', async ({ page }) => {
  const game = await changeKey(page, 'space-invaders', 'Space', 'p');
  const heading = game.getByRole('heading', { name: 'Space Invaders' });
  await page.keyboard.press('Control+p');
  await expect(heading).toBeVisible();
  await expect(game.getByRole('dialog', { name: 'Paused' })).toHaveCount(0);
  await page.keyboard.press('p');
  await expect(heading).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(game.getByRole('dialog', { name: 'Paused' })).toBeVisible();
});
