import { expect, test } from '@playwright/test';

test('Sticky Notes keeps the original through a failed migration and retries on edit', async ({ page }) => {
  const legacy = JSON.stringify([{ id: 42, content: 'Only surviving copy', x: 8, y: 8 }]);
  await page.addInitScript((original) => {
    if (sessionStorage.getItem('quota-tested')) return;
    sessionStorage.setItem('quota-tested', '1');
    localStorage.setItem('stickyNotes', original);
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name === 'stickyNotes') {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  }, legacy);
  await page.goto('/?app=sticky_notes');
  const app = page.locator('#sticky_notes[data-window-state]');
  const content = app.getByRole('textbox', { name: 'Note text' });
  await expect(content).toHaveValue('Only surviving copy');
  expect(await page.evaluate(() => localStorage.getItem('stickyNotes'))).toBe(legacy);
  await expect(app.getByRole('status')).toContainText('Could not save');
  await content.fill('Recovered note');
  await expect(app.getByRole('status')).toHaveText('Saved on this device');
  expect(await page.evaluate(() => localStorage.getItem('stickyNotes'))).toBeNull();
  await page.reload();
  await expect(content).toHaveValue('Recovered note');
});

test('editing a different sticky note in a second tab preserves the first edit', async ({ page, context }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seed-notes')) {
      sessionStorage.setItem('seed-notes', 'true');
      localStorage.setItem('stickyNotes', JSON.stringify([
        { id: 1, content: 'One', x: 8, y: 8 },
        { id: 2, content: 'Two', x: 228, y: 8 },
      ]));
    }
  });
  await page.goto('/?app=sticky_notes');
  const first = page.locator('#sticky_notes');
  await expect(first.getByRole('status')).toHaveText('Saved on this device');
  const second = await context.newPage();
  await second.goto('/?app=sticky_notes');
  const other = second.locator('#sticky_notes');
  await expect(other.getByRole('textbox', { name: 'Note text' }).last()).toHaveValue('Two');
  await first.getByRole('textbox', { name: 'Note text' }).first().fill('One changed');
  await expect(first.getByRole('status')).toHaveText('Saved on this device');
  await other.getByRole('textbox', { name: 'Note text' }).last().fill('Two changed');
  await expect(other.getByRole('status')).toHaveText('Saved on this device');
  await page.reload();
  await expect(first.getByRole('textbox', { name: 'Note text' }).last()).toHaveValue('Two changed');
  await expect(first.getByRole('textbox', { name: 'Note text' }).first()).toHaveValue('One changed');
});

test('Notepad preserves both drafts when a second tab saves over the same note', async ({ page, context }) => {
  await page.goto('/?app=notepad');
  const first = page.getByRole('region', { name: 'Notepad' });
  await expect(first.getByRole('status')).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('/?app=notepad');
  const second = other.getByRole('region', { name: 'Notepad' });
  await expect(second.getByRole('status')).toHaveText('Saved locally');
  await first.getByLabel('Note content').fill('From the first tab');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kali-notepad-notes')))
    .toContain('From the first tab');
  await second.getByLabel('Note content').fill('From the second tab');
  await expect(second.getByRole('alert')).toContainText('separate copy');
  await second.getByRole('button', { name: 'Dismiss' }).click();
  await other.reload();
  await expect(second.getByLabel('Note content')).toHaveValue('From the second tab');
  await second.getByRole('button', { name: 'Open note About Me', exact: true }).click();
  await expect(second.getByLabel('Note content')).toHaveValue('From the first tab');
});
