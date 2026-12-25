import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('Solitaire keeps each table and its undo history on a phone', async ({ page }) => {
  await page.goto('/apps/solitaire');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const choose = (value: string) => page.getByRole('combobox').selectOption(value);
  await button('24 cards in stock').tap();
  await expect(button('23 cards in stock')).toBeVisible();

  await choose('freecell');
  const card = page.getByRole('button', { name: /^Column 1,/ }).last();
  await expect(card).toBeInViewport();
  await card.tap();
  await button('Free cell 1, empty').tap();
  await expect(page.getByText('Moves: 1')).toBeVisible();
  await button('Undo').tap();
  await expect(button('Free cell 1, empty')).toBeEnabled();

  await choose('spider');
  await button('Deal row (5)').tap();
  await expect(button('Deal row (4)')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Column 10,/ }).last()).toBeInViewport();
  await choose('klondike');
  await expect(button('23 cards in stock')).toBeVisible();
  await choose('freecell');
  await button('Redo').tap();
  await expect(page.getByText('Moves: 1')).toBeVisible();
  await choose('spider');
  await expect(button('Deal row (4)')).toBeVisible();
});
