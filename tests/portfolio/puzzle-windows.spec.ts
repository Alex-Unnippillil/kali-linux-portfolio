import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 } });

test.describe('portrait Wordle', () => {
  test.use({ hasTouch: true });
  for (const [width, height] of [[320, 568], [375, 667], [390, 844]]) {
    test(`Wordle can type, delete and submit without scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/?app=wordle');
      const frame = page.locator('#wordle .windowMainScreen');
      const key = (name: string) => frame.getByRole('button', { name, exact: true });
      await expect(frame.getByRole('grid', { name: 'Wordle board' })).toBeInViewport({ ratio: 0.999 });
      await expect(key('Enter guess')).toBeInViewport({ ratio: 0.999 });
      await expect(key('Backspace')).toBeInViewport({ ratio: 0.999 });
      await key('Letter A').tap();
      await expect(frame.getByRole('textbox', { name: 'Guess' })).toHaveValue(/a/i);
      await key('Backspace').tap();
      await expect(frame.getByRole('textbox', { name: 'Guess' })).toHaveValue('');
      await key('Enter guess').tap();
      await expect(frame.getByRole('status').filter({ hasText: 'Enter a 5-letter word.' })).toBeInViewport({ ratio: 0.999 });
      await expect(frame.locator('.daily-grid')).toHaveJSProperty('scrollTop', 0);
    });
  }
});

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

// These titles open help in an effect. The playfield can appear one frame
// before the dialog, while the app behind it is about to become inert.
const firstVisitHelp = new Set(['2048', 'memory', 'minesweeper', 'simon']);

for (const [id, selector] of Object.entries(fields)) {
  test(id + ' fits its playfield in the landscape desktop window', async ({ page }) => {
    await page.goto('/?app=' + id);
    const app = page.locator('[id="' + id + '"][data-window-state] .windowMainScreen');
    if (id === 'hangman') await app.getByRole('button', { name: 'Start', exact: true }).click();
    if (firstVisitHelp.has(id)) {
      const help = app.getByRole('dialog', { name: /help/i });
      await help.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(help).toHaveCount(0);
    }
    const board = app.locator(selector).first();
    await expect(board).toBeVisible();
    await expect.poll(() => board.evaluate(node => node.closest('[inert]') === null)).toBe(true);
    await expect(board).toBeInViewport({ ratio: 0.99 });
    await expect.poll(async () => {
      const field = await board.boundingBox();
      const frame = await app.boundingBox();
      return field && frame && field.x >= frame.x - 1 && field.y >= frame.y - 1 &&
        field.x + field.width <= frame.x + frame.width + 1 && field.y + field.height <= frame.y + frame.height + 1;
    }).toBe(true);
  });
}
