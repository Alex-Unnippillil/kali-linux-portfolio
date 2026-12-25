import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('Connect Four restores one win, rolls it back and opens a new playable series', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?app=connect-four');
  const app = page.locator('[data-window-state][id="connect-four"]');
  const button = (name: string) => app.getByRole('button', { name, exact: true });
  const drop = async (column: number) => {
    const target = app.getByRole('button', { name: new RegExp(`^Column ${column}\\b`) });
    await target.click();
  };
  const win = async () => {
    for (const column of [1, 1, 2, 2, 3, 3, 4]) await drop(column);
  };
  await app.getByRole('dialog', { name: /help/i })
    .getByRole('button', { name: 'Close', exact: true }).click();
  await button('Settings').click();
  await button('2 Players').click();
  await button('Best of 3').click();
  await button('Close settings').click();
  await win();
  await expect(app.getByText('Match: 1-0')).toBeVisible();
  await page.reload();
  await expect(button('Play again')).toBeVisible();
  await expect(app.getByText('Match: 1-0')).toBeVisible();
  await button('Undo').click();
  await expect(app.getByText('Match: 0-0')).toBeVisible();
  await drop(4);
  await button('Play again').click();
  await win();
  await expect(app.getByText('Match: 2-0')).toBeVisible();
  await expect(app.getByText(/Match winner:/)).toBeVisible();
  await button('Play again').click();
  await drop(5);
  await expect(app.getByTestId('connect-four-cell-5-4')).toHaveAttribute('data-token', 'red');
  await expect(app.getByText('Match: 0-0')).toBeVisible();
  await button('Settings').click();
  await expect(app.getByText(/: 2 wins$/)).toBeVisible();
});

test.describe('touch controls', () => {
  test.use({ hasTouch: true });

  test('a second tap confirms a column until the player opts out', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?app=connect-four');
    const app = page.locator('[data-window-state][id="connect-four"]');
    const button = (name: string) => app.getByRole('button', { name, exact: true });
    await app.getByRole('dialog', { name: /help/i })
      .getByRole('button', { name: 'Close', exact: true }).tap();
    await button('Settings').tap();
    await button('2 Players').tap();
    await expect(button('Confirm move')).toHaveAttribute('aria-pressed', 'true');
    await button('Close settings').tap();
    const first = app.getByRole('button', { name: /^Column 1\b/ });
    const cell = app.getByTestId('connect-four-cell-5-0');
    await first.tap();
    await expect(cell).toHaveAttribute('data-token', '');
    await first.tap();
    await expect(cell).toHaveAttribute('data-token', 'red');
    await button('Settings').tap();
    await button('Confirm move').tap();
    await expect(button('Confirm move')).toHaveAttribute('aria-pressed', 'false');
    await button('Close settings').tap();
    await page.reload();
    await expect(cell).toHaveAttribute('data-token', 'red');
    await first.tap();
    await expect(app.getByTestId('connect-four-cell-4-0')).toHaveAttribute('data-token', 'yellow');
  });
});
