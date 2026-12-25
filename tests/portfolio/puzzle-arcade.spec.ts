import { expect, test, type Page } from '@playwright/test';

async function launch(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const app = page.locator(`[id="${id}"][data-window-state]`);
  await expect(app).toBeVisible();
  return app;
}

test('Sokoban accepts a tap through the crate artwork and replays from the beginning', async ({ page }) => {
  const app = await launch(page, 'sokoban');
  const crate = app.getByRole('img', { name: 'Crate', exact: true });
  await expect(crate).toBeInViewport({ ratio: 0.99 });
  const rect = await crate.boundingBox();
  if (!rect) throw new Error('The tutorial crate has no hit area');
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  const result = app.getByRole('dialog', { name: 'Level Complete' });
  await expect(result.getByText('Pushes: 1', { exact: true })).toBeVisible();
  await expect(result.getByText('Minimal pushes: 1', { exact: true })).toBeVisible();
  await result.getByRole('button', { name: 'Replay' }).click();
  await expect(crate).toBeVisible();
  await expect(app.getByText('Moves: 0')).toBeVisible();
  await app.getByRole('button', { name: 'Levels', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(app.getByRole('dialog')).toHaveCount(0);
});

test('2048 at double speed continues after merging in every direction', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('2048-seed', JSON.stringify(new Date().toISOString().slice(0, 10)));
    localStorage.setItem('2048-board', JSON.stringify([
      [2, 2, 0, 0], [2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    ]));
  });
  const app = await launch(page, '2048');
  await app.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await app.getByRole('combobox', { name: /speed/i }).selectOption('2');
  await app.getByRole('button', { name: 'Start autoplay demo' }).click();
  await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('2048-moves')))).toBeGreaterThan(2);
  await app.getByRole('button', { name: 'Stop autoplay demo' }).click();
  await expect(app.getByRole('button', { name: 'Undo last move' })).toBeEnabled();
});

test.describe('touch puzzles', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('Kali Crush highlights two neighbors and accepts their swap on a phone', async ({ page }) => {
    const app = await launch(page, 'candy-crush');
    await app.getByRole('button', { name: 'Hint', exact: true }).tap();
    const hints = app.locator('[data-hint=true]');
    await expect(hints).toHaveCount(2);
    // Selection dismisses the hint, so save both accessible labels first.
    const labels = await hints.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')!));
    for (const name of labels) await app.getByRole('button', { name, exact: true }).tap();
    const session = await page.evaluate(() => JSON.parse(localStorage.getItem('candy-crush:session')!));
    expect(session.moves).toBe(1);
    expect(session.score).toBeGreaterThan(0);
    expect(session.movesLeft).toBe(23);
  });
});
