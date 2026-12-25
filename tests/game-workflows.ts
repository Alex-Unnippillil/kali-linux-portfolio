import { expect, type Locator } from '@playwright/test';
import { controls, type Workflows } from './workflow-controls';

async function dismissHelp(body: Locator) {
  // Breakout also has a Close button behind the first-visit dialog.
  await body.getByRole('dialog', { name: /help/i })
    .getByRole('button', { name: 'Close', exact: true }).click();
}

async function checkPause(frame: Locator) {
  const { click, button } = controls(frame);
  await click('Pause');
  await expect(button('Resume')).toBeVisible();
  await click('Resume');
  await expect(button('Pause')).toBeVisible();
}

export const gameWorkflows: Workflows = {
  gomoku: async (frame) => {
    const { body, click, waitText } = controls(frame);
    await dismissHelp(body);
    await click('Place stone at row 8, column 8');
    await waitText('Black to move');
    await body.locator('select').first().selectOption('local');
    for (let i = 1; i <= 5; i++) {
      await click('Place stone at row 1, column ' + i);
      if (i < 5) await click('Place stone at row 2, column ' + i);
    }
    await waitText('Black wins!');
  },
  checkers: async (frame) => {
    const { body, label, click, waitText } = controls(frame);
    await dismissHelp(body);
    for (const key of ['Enter', 'ArrowUp', 'ArrowRight', 'Enter'])
      await label('Checkers board').press(key);
    await waitText('Moves to draw: 38');
    await click('Undo');
    await waitText('Moves to draw: 40');
    await click('Hint');
  },
  tictactoe: async (frame) => {
    const { body, label, click, waitText } = controls(frame);
    await dismissHelp(body);
    await click('O');
    await label('Row 2, column 2, X').waitFor();
    await click('Row 1, column 1, empty');
    await waitText("O's turn");
  },
  nonogram: async (frame) => {
    const { click, txt, waitText } = controls(frame);
    await click('Pause');
    await click('Resume');
    for (let i = 0; i < 10 && !(await txt('Puzzle solved!').isVisible()); i++) await click('Hint');
    await waitText('Puzzle solved!');
  },
  'word-search': async (frame) => {
    const { label, click, waitText } = controls(frame);
    await label('Language').selectOption('fr');
    await label('Difficulty').selectOption('medium');
    await waitText('Found: 0/8');
    await click('Hint');
    await label('Letter grid').scrollIntoViewIfNeeded();
  },
  '2048': async (frame) => {
    const { body, page, label, click, waitText } = controls(frame);
    await dismissHelp(body);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(600);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(600);
    await click('Undo last move');
    await click('Reset game');
    await waitText('Moves: 0');
    await label('2048 board').scrollIntoViewIfNeeded();
  },
  blackjack: async (frame) => {
    const { body, button, click, waitText } = controls(frame);
    await dismissHelp(body);
    await click('Add 1 chip');
    await click('Add 5 chip');
    await waitText('Bet: 6');
    await click('Deal');
    if (await button('Stand').isEnabled()) await click('Stand');
    await click('Repeat 6');
    await waitText('Bet: 6');
  },
  sudoku: async (frame) => {
    const { body } = controls(frame);
    const empty = body.locator('[role="gridcell"] input:enabled').first();
    for (let d = 1; d <= 9 && !(await empty.inputValue()); d++) await empty.press(String(d));
    await expect(empty).toHaveValue(/^[1-9]$/);
    await empty.press('Control+z');
    await expect(empty).toHaveValue('');
  },
  'candy-crush': async (frame) => {
    const { body, button } = controls(frame);
    await button('Shuffle (2)').click();
    await expect(button('Shuffle (1)')).toBeVisible();
    // Shuffle can trigger enough cascades to win in a single move. Check
    // that outcome and play the second booster on the new board.
    const next = body.getByRole('button', { name: 'Continue to Level 2' });
    const bomb = body.getByRole('button', { name: 'Color Bomb (1)', exact: true, disabled: false });
    await expect(next.or(bomb)).toBeVisible();
    if (await next.isVisible()) {
      await expect(body.getByRole('dialog', { name: 'Level complete' })).toContainText('in 1 move.');
      await next.click();
      await expect(button('Shuffle (2)')).toBeEnabled();
    }
    await bomb.click();
    await expect(button('Color Bomb (0)')).toBeDisabled();
  },
  chess: async (frame) => {
    const { body, label } = controls(frame);
    await body.locator('#chess-opponent-mode').selectOption('local');
    await expect(body.locator('#chess-ai-difficulty')).toBeDisabled();
    await label('Chess board').scrollIntoViewIfNeeded();
  },
  hangman: async (frame) => {
    const { page, button, label, click } = controls(frame);
    await click('Start');
    await click('Guess E');

    await page.waitForFunction(
      () => {
        const c = document.querySelector<HTMLCanvasElement>(
          'canvas[aria-label="Hangman game board"]',
        );
        if (!c) return false;
        const rgba = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        return rgba.some((v, i) => i % 4 === 3 && v !== 0);
      },
      null,
      { timeout: 5000 },
    );
    await expect(button('Guess E (used)')).toBeDisabled();
    await click('Use hint');
    await label('Hangman game board').scrollIntoViewIfNeeded();
  },
  battleship: async (frame) => {
    const { button, label, click } = controls(frame);
    await label('Toggle salvo mode').click();
    await click('Hide Targeting Heatmap');
    await button('Show Targeting Heatmap').waitFor();
    await click('Begin Battle');
    await click('Select target at 1,1');
    await expect(button('Select target at 1,1')).toHaveAttribute('aria-pressed', 'true');
    await button('Select target at 5,5').scrollIntoViewIfNeeded();
  },
  'connect-four': async (frame) => {
    const { body } = controls(frame);
    await dismissHelp(body);
    const c = body.getByRole('button', { name: /^Column 4/ });
    await c.click();

    await expect(body.getByTestId('connect-four-cell-5-3')).not.toHaveAttribute('data-token', '');
  },
  reversi: async (frame) => {
    const { body, page, click } = controls(frame);
    await click('Hint');
    await body.getByText(/Suggested move:/).waitFor();
    await body.getByRole('application').press('Enter');
    await page.waitForTimeout(1100);
    await click('Undo');
  },
  memory: async (frame) => {
    const { body, page, click } = controls(frame);
    await dismissHelp(body);
    await body
      .getByLabel(/Row 1, Column 1, (hidden|face down)/i)
      .first()
      .click();
    await body
      .getByLabel(/Row 1, Column 2, (hidden|face down)/i)
      .first()
      .click();
    await page.waitForTimeout(1000);
    await click('New Round');
  },
  simon: async (frame) => {
    const { body, button, click } = controls(frame);
    await dismissHelp(body);
    await click('Start');
    await expect(button('green pad')).toBeEnabled();
    await click('green pad');
    await expect(button('green pad')).toBeDisabled();
  },
  sokoban: async (frame) => {
    const { click } = controls(frame);
    await click('Next level');
    await click('Previous level');
    await click('Hint');
    await click('Preview solution path');
  },
  solitaire: async (frame) => {
    const { body, button, click } = controls(frame);
    await click('24 cards in stock');
    await button('23 cards in stock').waitFor();
    await click('Undo');
    await button('24 cards in stock').waitFor();
    await click('Redo');
    await button('23 cards in stock').waitFor();

    await button('23 cards in stock').scrollIntoViewIfNeeded();
    await expect(body.locator('.sol-card-face-front').first()).toHaveCSS('position', 'absolute');
  },
  wordle: async (frame) => {
    const { body, label, click } = controls(frame);
    for (const ch of 'APPLE') await click('Letter ' + ch);
    await label('Row 1 Column 5: E filled').waitFor();
    await body.getByRole('button', { name: /^enter guess$/i }).click();

    await expect(label('Row 1 Column 5: E filled')).not.toBeVisible();
  },
  minesweeper: async (frame) => {
    const { body, page, button, label, click } = controls(frame);
    await dismissHelp(body);
    await label('Minesweeper grid').press('Enter');

    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('minesweeper-state') || '{}').board?.[0][0][1] === 1,
      null,
      { timeout: 5500 },
    );
    await label('Minesweeper grid').press('p');
    await button('Resume').waitFor();
    await label('Minesweeper grid').press('p');
    await click('Reset game');
  },
  asteroids: async (frame) => {
    const { body, page, click, key } = controls(frame);
    await dismissHelp(body);
    await click('Novice');
    await page.waitForTimeout(250);
    await page.keyboard.down('ArrowUp');
    await key('Space');
    await page.waitForTimeout(280);
    await page.keyboard.up('ArrowUp');

    await checkPause(frame);
  },
  breakout: async (frame) => {
    const { body, page, click, key } = controls(frame);
    await dismissHelp(body);
    await click('Default layout');
    await body.locator('canvas').first().click({ timeout: 3500 });
    await key('Space');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(210);
    await page.keyboard.up('ArrowLeft');

    await checkPause(frame);
  },
  'car-racer': async (frame) => {
    const { page, click, key } = controls(frame);
    await click('Blue');
    await click('Start');
    await page.waitForTimeout(160);
    await key('ArrowRight');

    await checkPause(frame);
  },
  'lane-runner': async (frame) => {
    const { body, key } = controls(frame);
    await dismissHelp(body);
    await key('ArrowLeft');
    await key('ArrowUp');

    await checkPause(frame);
  },
  pacman: async (frame) => {
    const { body, page, click, key } = controls(frame);
    await dismissHelp(body);
    await click('Start');
    await key('ArrowRight');
    await page.waitForTimeout(400);

    await checkPause(frame);
  },
  snake: async (frame) => {
    const { body, page, key } = controls(frame);
    await dismissHelp(body);
    await key('ArrowUp');
    await page.waitForTimeout(200);
    await key('ArrowRight');

    await checkPause(frame);
  },
  pinball: async (frame) => {
    const { body, button, click, key } = controls(frame);
    await click('Launch ball');
    await body.locator('[data-phase=playing]').waitFor({ timeout: 3500 });
    await key('ArrowLeft');
    await click('Nudge table');
    await click('Pause game');
    await expect(button('Continue')).toBeVisible();
  },
  'space-invaders': async (frame) => {
    const { body, click, key } = controls(frame);
    await dismissHelp(body);
    await click('Start');
    await key('Space');
    await key('ArrowRight');
    await key('Space');

    await checkPause(frame);
  },
  'flappy-bird': async (frame) => {
    const { body, button, key } = controls(frame);
    await dismissHelp(body);
    await body.getByRole('button', { name: /^start$/i }).click({ timeout: 4000 });
    await key('Space');

    await checkPause(frame);
  },
  tetris: async (frame) => {
    const { body, key } = controls(frame);
    await body.getByRole('application', { name: /Tetris board/ }).focus();
    await key('ArrowUp');
    await key('Shift');
    await key('Space');

    await checkPause(frame);
  },
  pong: async (frame) => {
    const { click, key } = controls(frame);
    await click('Practice');
    await key('ArrowDown');

    await checkPause(frame);
  },
  phaser_matter: async (frame) => {
    const { page } = controls(frame);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(950);
    await page.keyboard.up('ArrowRight');

    await checkPause(frame);
  },
  frogger: async (frame) => {
    const { body, key } = controls(frame);
    await dismissHelp(body);
    await key('ArrowUp');
    await key('ArrowDown');

    await checkPause(frame);
  },
  platformer: async (frame) => {
    const { key } = controls(frame);
    await key('ArrowRight');
    await key('Space');

    await checkPause(frame);
  },
  'tower-defense': async (frame) => {
    const { body, button, click, waitText } = controls(frame);
    await dismissHelp(body);
    await click('Start Waves');
    await expect(button('Start Waves')).toBeDisabled();
    await waitText('Defense Active');
    await click('Reset Run');
    await expect(button('Start Waves')).toBeEnabled();
    await waitText('Planning');
  },
};
