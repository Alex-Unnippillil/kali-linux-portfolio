import { test, expect } from '@playwright/test';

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
