import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, id: string) {
  await page.goto('/?app=' + id);
  return page.locator('[id="' + id + '"][data-window-state] .windowMainScreen');
}

test('local instruments work without a permission grant in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const serial = await open(page, 'serial-terminal');
  await serial.getByRole('button', { name: 'Load sample' }).click();
  await expect(serial.getByLabel('Serial output')).toContainText('21.8 °C');
  await serial.getByRole('button', { name: 'Clear Output' }).click();
  await expect(serial).toContainText('Bytes received: 0');
  const monitor = await open(page, 'resource-monitor');
  await expect(monitor.getByRole('figure')).toHaveCount(4);
  const fps = monitor.getByRole('figure').getByText(/\d+\.\d FPS/);
  await expect(fps).toBeVisible();
  await monitor.getByRole('button', { name: 'Pause' }).click();
  await expect(monitor.getByRole('status')).toContainText('Paused');
  await monitor.getByText('Recent measurements').press('Enter');
  const latest = monitor.getByRole('table', { name: 'Recent browser measurements' }).getByRole('row').nth(1);
  await expect(latest.getByRole('cell').nth(2)).toHaveText((await fps.innerText()).trim());
  const recorder = await open(page, 'screen-recorder');
  await expect(recorder.getByRole('button', { name: 'Start Recording' })).toBeInViewport();
  await recorder.getByRole('button', { name: 'Microphone Off' }).click();
  await expect(recorder.getByRole('button', { name: 'Microphone On' })).toBeVisible();
});

test('Files protects unsaved edits on failure and keeps changes after navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', { value: undefined });
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined });
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'faux_file_system_v1' && sessionStorage.getItem('deny-save')) {
        throw new DOMException('Full', 'QuotaExceededError');
      }
      set.call(this, key, value);
    };
  });
  const files = await open(page, 'files');
  const button = (name: string) => files.getByRole('button', { name, exact: true });
  await button('Projects').click();
  await button('portfolio-overview.md').click();
  const editor = files.getByLabel('File content');
  await editor.fill('# Retain this draft');
  await page.evaluate(() => sessionStorage.setItem('deny-save', '1'));
  page.once('dialog', dialog => dialog.accept());
  await button('launch-checklist.json').click();
  await expect(files.getByText(/Could not save/)).toBeVisible();
  await expect(editor).toHaveValue('# Retain this draft');
  await page.evaluate(() => sessionStorage.removeItem('deny-save'));
  await button('Save changes').click();
  await expect(files.getByRole('heading', { name: 'Retain this draft' })).toBeVisible();
  await button('launch-checklist.json').click();
  await expect(editor).toHaveValue(/ready/);
  await button('portfolio-overview.md').click();
  await expect(editor).toHaveValue('# Retain this draft');
  const search = files.getByLabel('Find in files');
  await search.fill('no-such-name');
  await search.press('Enter');
  await expect(files.getByText('No matches')).toBeVisible();
  await search.fill('checklist');
  await search.press('Enter');
  await expect(files.getByText('Projects/launch-checklist.json')).toBeVisible();
});

test('Files preserves an empty recovery draft and stops navigation if a write is denied', async ({ page }) => {
  await page.addInitScript(() => {
    const entry = (name: string, text: string) => ({
      kind: 'file', name, getFile: async () => new File([text], name),
      createWritable: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
    });
    const draft = { getFileHandle: async () => ({ ...entry('sample.txt', ''),
      createWritable: async () => ({ write: async () => {}, close: async () => {} }),
    }) };
    const root = { name: '', getDirectoryHandle: async () => draft, async *values() {
      yield entry('sample.txt', 'original');
      yield entry('preview.mp4', 'binary');
    } };
    Object.defineProperty(navigator, 'storage', { value: { getDirectory: async () => root } });
  });
  const files = await open(page, 'files');
  const button = (name: string) => files.getByRole('button', { name, exact: true });
  await button('preview.mp4').click();
  await expect(files.getByText('Read-only file')).toBeVisible();
  await expect(files.getByLabel('File content')).toHaveCount(0);
  await button('sample.txt').click();
  const editor = files.getByLabel('File content');
  await expect(editor).toHaveValue('');
  await expect(button('Save changes')).toBeEnabled();
  await editor.fill('preserve me');
  page.once('dialog', dialog => dialog.accept());
  await button('preview.mp4').click();
  await expect(files.getByText(/Save permission denied/)).toBeVisible();
  await expect(editor).toHaveValue('preserve me');
});

test('Files can enter the OPFS recovery folder and return to root with a simulated storage provider', async ({ page }) => {
  await page.addInitScript(() => {
    const recovery = {
      kind: 'directory',
      name: 'unsaved',
      async *values() { yield { kind: 'file', name: 'draft.txt' }; },
    };
    const root = {
      name: '',
      getDirectoryHandle: async (name: string) => {
        if (name !== recovery.name) throw new DOMException('No such directory', 'NotFoundError');
        return recovery;
      },
      async *values() { yield recovery; },
    };
    Object.defineProperty(navigator, 'storage', { value: { getDirectory: async () => root } });
  });
  const files = await open(page, 'files');
  const button = (name: string) => files.getByRole('button', { name, exact: true });
  await expect(files.getByText('Workspace mode')).toBeVisible();
  await button('unsaved').click();
  await expect(button('draft.txt')).toBeVisible();
  await button('Back').click();
  await expect(button('unsaved')).toBeVisible();
  await expect(button('draft.txt')).toHaveCount(0);
});
