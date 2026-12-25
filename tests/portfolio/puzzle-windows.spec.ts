import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 } });

const fields = {
  '2048': '[aria-label="2048 board"]',
  'word-search': '[aria-label="Letter grid"]',
  simon: '.bezel',
  sokoban: '[aria-label="Warehouse floor"]',
  minesweeper: '[aria-label="Minesweeper grid"]',
  sudoku: '[role=grid]',
  wordle: '[role=grid]',
  memory: '.deck',
  hangman: '[aria-label="Hangman game board"]',
  nonogram: 'canvas',
  'candy-crush': '[aria-label="Kali Crush grid"]',
};

for (const [id, selector] of Object.entries(fields)) {
  test(id + ' fits its playfield in the landscape desktop window', async ({ page }) => {
    await page.goto('/?app=' + id);
    const app = page.locator('[id="' + id + '"][data-window-state] .windowMainScreen');
    if (id === 'hangman') await app.getByRole('button', { name: 'Start', exact: true }).click();
    const board = app.locator(selector).first();
    await expect(board).toBeVisible();
    const close = app.getByRole('dialog', { name: /help/i }).getByRole('button', { name: 'Close', exact: true });
    if (await close.isVisible()) await close.click();
    await expect(board).toBeInViewport({ ratio: 0.99 });
    await expect.poll(async () => {
      const field = await board.boundingBox();
      const frame = await app.boundingBox();
      return field && frame && field.x >= frame.x - 1 && field.y >= frame.y - 1 &&
        field.x + field.width <= frame.x + frame.width + 1 && field.y + field.height <= frame.y + frame.height + 1;
    }).toBe(true);
  });
}
