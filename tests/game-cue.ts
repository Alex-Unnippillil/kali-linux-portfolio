import { expect, type Locator, type Page } from '@playwright/test';

// Fresh windows should accept input immediately. Check the cue before any
// interaction can implicitly scroll it into view or dismiss a modal.
export async function expectGameReady(root: Locator | Page) {
  const cue = root.locator('[data-game-cue]');
  await expect(cue).toBeInViewport({ ratio: 0.99 });
  await expect(cue).toHaveText(/\S/);
  await expect(root.getByRole('dialog', { name: /help/i })).toHaveCount(0);
  await expect(root.locator('[data-game-viewport] > [inert]')).toHaveCount(0);
}
