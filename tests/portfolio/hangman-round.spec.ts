import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`Hangman saves a playable phrase and records a win and a loss at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/?app=hangman');
    const app = page.locator('#hangman[data-window-state]');
    const click = (name: string) => app.getByRole('button', { name, exact: true }).click();
    const editor = app.getByLabel('Custom word list');
    await click('Options');
    await editor.fill('1234 -- !');
    await click('Import list');
    await expect(app.getByText(/No valid words found/)).toBeVisible();
    await expect(app.getByRole('button', { name: 'Play custom' })).toBeDisabled();
    await editor.fill('Red-Moon\nred-moon\n1234');
    await click('Import list');
    await expect(editor).toHaveValue('red-moon');
    await click('Play custom');
    await click('Hide options');
    for (const letter of 'REDMON') await click('Guess ' + letter);
    await expect(app.getByText('You won!', { exact: true })).toBeVisible();
    await expect(app.getByTestId('hangman-phrase')).toHaveText('RED-MOON');
    await click('Play again');
    for (const letter of 'ABCFGH') await click('Guess ' + letter);
    await expect(app.getByText('You lost', { exact: true })).toBeVisible();
    await page.reload();
    await click('Options');
    await expect(editor).toHaveValue('red-moon');
    await expect(app.getByText('Win rate: 50% (1/2)')).toBeVisible();
    await click('Clear list');
    await page.reload();
    await click('Options');
    await expect(editor).toHaveValue('');
    await expect(app.getByText('No custom list yet')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
