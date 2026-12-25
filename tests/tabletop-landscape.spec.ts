import { expect, test, type Locator } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, contextOptions: { reducedMotion: 'reduce' } });

// Check the first playable view before clicking a piece. Playwright normally
// scrolls the target into view, which can disguise an off-screen board.
const cases: [string, boolean, (game: Locator) => Locator][] = [
  ['chess', false, game => game.getByLabel('Chess board', { exact: true })],
  ['checkers', true, game => game.getByLabel('Checkers board', { exact: true })],
  ['gomoku', true, game => game.getByLabel('Place stone at row 15, column 15')],
  ['reversi', false, game => game.getByLabel('Reversi board', { exact: true })],
  ['battleship', false, game => game.getByLabel('Place ship at 10,10')],
  ['connect-four', true, game => game.getByRole('grid')],
  ['solitaire', false, game => game.getByRole('button', { name: /^Tableau 7 card/ })],
  ['blackjack', true, game => game.getByRole('button', { name: 'Deal', exact: true })],
  ['tictactoe', true, game => game.getByLabel('Row 3, column 3, empty')],
  ['tower-defense', true, game => game.getByLabel('Tower defense map canvas')],
  ['tetris', false, game => game.getByLabel('Active Tetris board')],
];

for (const [id, help, target] of cases) {
  test(`landscape keeps the initial ${id} play area visible`, async ({ page }) => {
    await page.goto('/?app=' + id);
    const game = page.locator(`#${id}[data-window-state] .windowMainScreen`);
    if (help) {
      await game.getByRole('dialog', { name: /help/i })
        .getByRole('button', { name: 'Close', exact: true }).click();
    }
    if (id === 'tictactoe') await game.getByRole('button', { name: 'X', exact: true }).click();
    await expect(target(game)).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => game.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    if (id === 'battleship') {
      await game.getByRole('button', { name: 'Begin Battle' }).click();
      await expect(game.getByLabel('Select target at 10,10')).toBeInViewport({ ratio: 0.99 });
    }
  });
}
