import { expect, test } from '@playwright/test';
import { applyMove, createBoard, getTurnResolution } from '../components/apps/reversiLogic';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('Reversi counts a completed match once across settings changes, undo and restart', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?app=reversi');
  const app = page.locator('#reversi[data-window-state]');
  const button = (name: string) => app.getByRole('button', { name, exact: true });
  const board = app.getByRole('application');
  await button('Sound: On').click();
  await button('Window maximize').click();
  const replay = button('Play Again');
  const hint = app.getByText(/Suggested move/);
  // Each move adds a disk. The two pairs of starting disks leave at most 60 turns.
  for (let turn = 0; turn < 60; turn++) {
    const ready = app.getByText('Your turn', { exact: true });
    await expect(ready.or(replay)).toBeVisible({ timeout: 10000 });
    await expect(button('Hint').and(page.locator(':enabled')).or(replay)).toBeVisible({ timeout: 10000 });
    if (await replay.count()) break;
    if (turn === 0) await board.press('h');
    else await button('Hint').click();
    await expect(hint.or(replay)).toBeVisible();
    if (await replay.count()) break;
    await board.press('Enter');
    await expect(hint).toHaveCount(0);
  }
  await expect(replay).toBeVisible();

  let position = createBoard();
  let player = 'B';
  for (const text of await app.getByRole('listitem').allTextContents()) {
    const move = text.match(/(You|AI)\s+\S+\s+([A-H])([1-8])$/);
    if (!move) throw new Error('Invalid history entry ' + text);
    let turn = getTurnResolution(position, player);
    if (turn.kind === 'pass') {
      if (!turn.nextPlayer) throw new Error('Missing player after pass');
      player = turn.nextPlayer;
      turn = getTurnResolution(position, player);
    }
    expect(turn.kind).toBe('play');
    expect(move[1]).toBe(player === 'B' ? 'You' : 'AI');
    const row = Number(move[3]) - 1;
    const col = move[2].charCodeAt(0) - 65;
    expect(turn.legalMoves).toHaveProperty(row + '-' + col);
    position = applyMove(position, row, col, player);
    player = player === 'B' ? 'W' : 'B';
  }
  const end = getTurnResolution(position, player);
  expect(end.kind).toBe('gameover');
  expect(end.winner).toBeTruthy();
  await expect(app.getByText(/Final score/)).toContainText(`You ${end.score?.black} : AI ${end.score?.white}`);
  const wins = async () => page.evaluate(() => JSON.parse(localStorage.getItem('reversiWins')!));
  const totals = { player: Number(end.winner === 'B'), ai: Number(end.winner === 'W') };
  await expect.poll(wins).toEqual(totals);
  await app.getByLabel('Difficulty', { exact: true }).selectOption('easy');
  await button('Opening Book: Enabled').click();
  await expect(button('Opening Book: Disabled')).toBeVisible();
  expect(await wins()).toEqual(totals);
  await button('Undo').click();
  await expect.poll(wins).toEqual({ player: 0, ai: 0 });
  await expect(button('Hint')).toBeEnabled();
  await button('Reset').click();
  await expect(app.getByText(/No moves yet/)).toBeVisible();
});

test('Reversi tolerates invalid saved settings and a missing win record', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('reversiSettings', '{"difficulty":"unknown","diskTheme":"bad","sound":false}');
    localStorage.setItem('reversiWins', 'null');
  });
  await page.goto('/?app=reversi');
  const app = page.locator('#reversi[data-window-state]');
  await expect(app.getByText(/Wins .* You 0 .* AI 0/)).toBeVisible();
  await expect(app.getByLabel('Difficulty', { exact: true })).toHaveValue('medium');
  await expect(app.getByRole('button', { name: 'Sound: Off' })).toBeVisible();
  await expect(app.getByRole('button', { name: 'Theme: Dark' })).toBeVisible();
});
