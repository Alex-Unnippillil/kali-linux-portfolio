import { expect, test } from '@playwright/test';

test('a custom word search survives reload, records a drag and starts another puzzle', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/apps/word_search?seed=quartz&words=RAIN,CLOUD&diagonal=0');
  const grid = page.getByRole('grid', { name: 'Word search grid' });
  await expect(grid.getByRole('gridcell')).toHaveCount(144);
  await expect(grid).toBeInViewport({ ratio: 0.99 });
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true });
  if (await close.isVisible()) await close.click();
  const positions = await page.evaluate(() => JSON.parse(localStorage.getItem('game:word_search:save')!).placements[0].positions);
  const cell = ({ row, col }: {row: number; col: number}) => grid.getByRole('gridcell').nth(row * 12 + col);
  await cell(positions[0]).hover();
  await page.mouse.down();
  await cell(positions[positions.length - 1]).hover();
  await page.mouse.up();
  // A live region also announces the word immediately after the drag.
  const rain = page.getByRole('list').getByText('RAIN', { exact: true });
  await expect(rain).toHaveClass(/word-found/);
  await expect(page.getByRole('status').filter({ hasText: 'Found word RAIN' })).toBeAttached();
  await page.reload();
  await expect(rain).toHaveClass(/word-found/);
  await expect(page.getByLabel('Allow diagonal words')).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(grid).toBeInViewport({ ratio: 0.99 });
  const original = await grid.innerText();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect.poll(() => grid.innerText()).not.toEqual(original);
  await expect(rain).toBeVisible();
  await expect(rain).not.toHaveClass(/word-found/);
});
