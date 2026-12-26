import { expect, test } from '@playwright/test';

test('Todoist keeps the scrollable form inside a short landscape window', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?app=todoist');
  const frame = page.locator('#todoist[data-window-state]');
  const tasks = frame.getByRole('region', { name: 'Tasks' });
  await expect(tasks.getByLabel('Quick add')).toBeVisible();
  await expect.poll(() => frame.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
  const transfer = tasks.getByRole('button', { name: 'Export CSV' });
  await transfer.scrollIntoViewIfNeeded();
  await expect(transfer).toBeInViewport();
  await expect(frame.getByRole('button', { name: 'Window close', exact: true })).toBeInViewport();
  await tasks.getByLabel('Quick add').fill('Plan !1');
  await tasks.getByLabel('Quick add').press('Enter');
  const priority = tasks.getByRole('img', { name: 'High priority' });
  await priority.scrollIntoViewIfNeeded();
  await expect(priority).toBeInViewport();
  await expect.poll(() => frame.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
});

test('Files never restores an edit into another picked folder with identical names', async ({ page }) => {
  await page.addInitScript(() => {
    const cache = {
      getFileHandle: async (name: string) => ({
        createWritable: async () => ({
          write: async (value: string) => sessionStorage.setItem('draft-' + name, value),
          close: async () => {},
        }),
        getFile: async () => {
          const value = sessionStorage.getItem('draft-' + name);
          if (value === null) throw new DOMException('Not found', 'NotFoundError');
          return new File([value], name);
        },
      }),
    };
    const root = { name: '', getDirectoryHandle: async () => cache, async *values() {} };
    Object.defineProperty(navigator, 'storage', { value: { getDirectory: async () => root } });
    if (!window.FileSystemDirectoryHandle) {
      Object.defineProperty(window, 'FileSystemDirectoryHandle', {
        value: class { async *values() {} },
      });
    }
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: async () => ({
        name: 'Documents', kind: 'directory',
        async *values() {
          yield {
            kind: 'file', name: 'plan.txt',
            getFile: async () => new File([sessionStorage.getItem('source') ?? 'first'], 'plan.txt'),
          };
        },
      }),
    });
  });
  await page.goto('/?app=files');
  const files = page.locator('#files[data-window-state]');
  const open = async () => {
    await files.getByRole('button', { name: 'Open Folder' }).click();
    await files.getByRole('button', { name: 'plan.txt' }).click();
  };
  await open();
  const editor = files.getByLabel('File content');
  await expect(editor).toHaveValue('first');
  await editor.fill('private first draft');
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).some(key =>
    key.startsWith('draft-') && sessionStorage.getItem(key) === 'private first draft',
  ))).toBe(true);
  await page.evaluate(() => sessionStorage.setItem('source', 'second'));
  await page.reload();
  await open();
  await expect(editor).toHaveValue('second');
});
