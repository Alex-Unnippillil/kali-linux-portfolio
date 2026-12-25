import { test, expect } from '@playwright/test';

test('phone training scores the first visible card and clears a pending answer on reset', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=blackjack');
  const game = page.locator('#blackjack .windowMainScreen');
  await game.getByRole('dialog', { name: /blackjack help/i })
    .getByRole('button', { name: 'Close', exact: true }).click();
  await game.getByText('Show History', { exact: true }).click();
  await expect(game.getByText(/Finish a hand/)).toBeVisible();
  await game.getByText('Practice Count', { exact: true }).click();
  const card = game.getByLabel('Current card');
  await expect(card).toBeInViewport({ ratio: 1 });
  const rank = (await card.innerText()).slice(0, -1);
  const value = ['A', 'K', 'Q', 'J', '10'].includes(rank) ? -1 : Number(rank) < 7 ? 1 : 0;
  const guess = game.getByLabel('Enter running count guess');
  await guess.fill(String(value));
  await guess.press('Enter');
  await expect(game.getByText('Streak: 1', { exact: true })).toBeVisible();
  await game.getByText('New Shoe', { exact: true }).click();
  await expect(guess).toBeEditable();
  await expect(guess).toHaveValue('');
  await expect(game.getByText('Streak: 0', { exact: true })).toBeVisible();
  await game.getByText('Exit', { exact: true }).click();
  await expect(game.getByRole('button', { name: 'Add 1 chip', exact: true })).toBeVisible();
});

test('blackjack allows betting and hitting', async ({ page }) => {
  await page.goto('/apps/blackjack');
  await page.getByRole('dialog', { name: /blackjack help/i })
    .getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByLabel('Add 1 chip', { exact: true }).click();
  await expect(page.getByText('Bet: 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Deal' }).click();
  await expect(page.getByText('Dealer', { exact: true })).toBeVisible();
  const hitButton = page.getByRole('button', { name: 'Hit', exact: true });
  // A natural already has 21. Finish that hand before exercising a hit.
  for (let i = 0; i < 8 && await hitButton.isDisabled(); i++) {
    await page.getByRole('button', { name: 'Stand', exact: true }).click();
    await page.getByRole('button', { name: 'Repeat 1' }).click();
    await page.getByRole('button', { name: 'Deal', exact: true }).click();
  }
  await expect(hitButton).toBeVisible();
  const activeHand = page.locator('[aria-current="step"]');
  await expect(activeHand.getByRole('img')).toHaveCount(3);
  await hitButton.click();
  await expect(page.getByText(/choose your action|Round settled/i)).toBeVisible();
  if (await hitButton.isVisible()) {
    await expect(activeHand.getByRole('img')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Double', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Stand', exact: true }).click();
  }
  await expect(page.getByText(/Round settled/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Repeat 1' })).toBeEnabled();
});
