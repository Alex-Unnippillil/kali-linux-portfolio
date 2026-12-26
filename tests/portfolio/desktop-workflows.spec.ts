import { test, expect, type Page } from '@playwright/test';

async function app(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const frame = page.locator('[data-window-state][id="' + id + '"]');
  await expect(frame).toBeVisible();
  return frame.locator('.windowMainScreen');
}

test('Files protects the disk copy and exports a changed draft', async ({ page }) => {
  await page.addInitScript(() => {
    const draft = {
      getFileHandle: async () => ({
        getFile: async () => new File(['draft'], 'draft.txt'),
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      }),
    };
    const dir = {
      name: '',
      getDirectoryHandle: async () => draft,
      async *values() {
        yield {
          kind: 'file',
          name: 'example.txt',
          getFile: async () => new File([sessionStorage.getItem('sample') || 'original'], 'example.txt'),
          createWritable: async () => {
            sessionStorage.setItem('attempt', 'yes');
            throw Error('Blocked write');
          },
        };
      },
    };
    Object.defineProperty(navigator, 'storage', { value: { getDirectory: async () => dir } });
  });
  const body = await app(page, 'files');
  await body.getByRole('button', { name: 'example.txt', exact: true }).click();
  await expect(body.getByLabel('Original on disk')).toHaveValue('original');
  await body.getByLabel('File content').fill('second version');
  await page.evaluate(() => sessionStorage.setItem('sample', 'external edit'));
  await body.getByRole('button', { name: 'Save changes' }).click();
  await expect(body.getByLabel('Original on disk')).toHaveValue('external edit');
  expect(await page.evaluate(() => sessionStorage.getItem('attempt'))).toBeNull();
  const download = page.waitForEvent('download');
  await body.getByText('Download draft copy').click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toBe('second version');
  page.once('dialog', (d) => d.accept());
  await body.getByText('Reload from disk').click();
  await expect(body.getByLabel('File content')).toHaveValue('external edit');
});

test('two tabs editing the same sticky note preserve both revisions', async ({ page, context }) => {
  const first = await app(page, 'sticky_notes');
  await first.getByRole('button', { name: /add note/i }).click();
  await first.getByLabel('Note text').fill('shared note');
  await expect(first.getByRole('status')).toHaveText('Saved on this device');
  const second = await app(await context.newPage(), 'sticky_notes');
  await expect(second.getByLabel('Note text')).toHaveValue('shared note');
  await first.getByLabel('Note text').fill('left revision');
  await expect(first.getByRole('status')).toHaveText('Saved on this device');
  await second.getByLabel('Note text').fill('right revision');
  await expect(second.getByRole('status')).toContainText('Saved both versions');
  await page.reload();
  await expect(first.getByLabel('Note text')).toHaveCount(2);
  expect(
    await first
      .getByLabel('Note text')
      .evaluateAll((items) => items.map((el) => (el as HTMLTextAreaElement).value).sort()),
  ).toEqual(['left revision', 'right revision']);
});

test('Trash rechecks the entry after a competing edit', async ({ page }) => {
  const trash = await app(page, 'trash');
  await page.evaluate(() => {
    const rows = [{ id: 'notepad', title: 'Old draft', closedAt: Date.now() }];
    localStorage.setItem('window-trash', JSON.stringify(rows));
    window.dispatchEvent(new Event('trash-change'));
    window.confirm = () => {
      localStorage.setItem(
        'window-trash',
        JSON.stringify([{ id: 'calculator', title: 'New window', closedAt: Date.now() }]),
      );
      return true;
    };
  });
  await trash.getByText('Old draft', { exact: true }).click();
  await trash.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(trash.getByRole('alert')).toContainText('Trash changed');
  await expect(trash.getByText('New window', { exact: true })).toBeVisible();
  await expect(page.locator('[data-window-state][id=notepad]')).toHaveCount(0);
});

test('task CSV preview isolates bad dates and duplicates before committing', async ({ page }) => {
  const body = await app(page, 'todoist');
  const file = {
    name: 'tasks.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('title,due\nRead,2027-01-05\nRead,2027-01-05\nOther,2027-02-29'),
  };
  await body.getByLabel('Import CSV').setInputFiles(file);
  await expect(body.getByText('1 new · 1 duplicates · 1 invalid')).toBeVisible();
  await body.getByText('Cancel import').click();
  await expect(body.getByRole('listitem')).toHaveCount(0);
  await body.getByLabel('Import CSV').setInputFiles(file);
  await body.getByText('Import new tasks').click();
  await expect(body.getByRole('listitem')).toHaveCount(1);
  await expect(body.getByRole('listitem')).toContainText('Read');
});

test('currency shows the offline calculation in both directions', async ({ page }) => {
  const body = await app(page, 'converter');
  await body
    .locator('select')
    .filter({ has: page.locator('option[value=currency]') })
    .selectOption('currency');
  await body.getByLabel('Value in USD').fill('10');
  await expect(body.getByText(/10 × 0.9 ≈ 9 EUR/)).toBeVisible();
  await body
    .getByRole('tabpanel', { name: 'Unit', exact: true })
    .getByRole('button', { name: 'Swap units', exact: true })
    .click();
  await body.getByLabel('Value in EUR').fill('9');
  await expect(body.getByText(/9 × 1.1111111 ≈ 10 USD/)).toBeVisible();
});

test('offline undo restores the city order and all five forecast temperatures', async ({ page, context }) => {
  const body = await app(page, 'weather');
  const remove = body.getByRole('button', { name: /^Remove / });
  await expect(
    remove
      .first()
      .or(body.getByRole('button', { name: 'Load demo cities' }))
      .first(),
  ).toBeVisible();
  await context.setOffline(true);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  if (!(await remove.count())) await body.getByRole('button', { name: 'Load demo cities' }).click();
  await expect(remove).toHaveCount(4);
  const names = () => remove.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  const before = await names();
  expect(before[1]).toBe('Remove Tokyo');
  const forecast = body.getByText(/^-?\d+°$/);
  await expect(forecast).toHaveCount(20);
  const temperatures = await forecast.allTextContents();
  expect(temperatures.slice(5, 10)).toEqual(['22°', '21°', '24°', '23°', '26°']);
  await remove.nth(1).click();
  await expect(forecast).toHaveCount(15);
  await expect(body.getByRole('button', { name: 'Open Tokyo details' })).toHaveCount(0);
  await body.getByRole('button', { name: 'Undo removal' }).click();
  expect(await names()).toEqual(before);
  await expect(forecast).toHaveText(temperatures);
});

for (const { id, label, launches, expected } of [
  { id: 'games', label: 'Recently Played', launches: ['pong', 'snake', 'calculator'], expected: ['Snake', 'Pong'] },
  { id: 'workspace', label: 'Recent', launches: ['files', 'terminal', 'snake'], expected: ['Terminal', 'Files'] },
]) {
  test(id + ' shows its own launches in most recent order', async ({ page }) => {
    await page.goto('/');
    const menu = page.locator('#desktop-applications-menu');
    const launch = async (appId: string) => {
      await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
      await menu.getByRole('searchbox').fill(appId);
      await menu.locator('button[data-app-id="' + appId + '"]').click();
      const frame = page.locator('[data-window-state][id="' + appId + '"]');
      await expect(frame).toBeVisible();
      return frame;
    };
    for (const appId of launches) {
      const frame = await launch(appId);
      await frame.getByRole('button', { name: 'Window close', exact: true }).click();
      await expect(frame).toHaveCount(0);
    }
    const body = (await launch('desktop-folder-' + id)).locator('.windowMainScreen');
    await body.getByRole('button', { name: label, exact: true }).click();
    const cards = body.locator('button[title]');
    await expect(cards).toHaveText(expected);
    await cards.first().press('Enter');
    await expect(page.locator('[data-window-state][id="' + launches[1] + '"]')).toBeVisible();
  });
}
test('Utilities shows why a description matched', async ({ page }) => {
  const body = await app(page, 'desktop-folder-utilities');
  await body.getByRole('searchbox').fill('six-digit');
  await expect(body.locator('button[title="Color Picker"] small')).toContainText('six-digit');
});

test('labs pass only a chosen example to the companion utility', async ({ page }) => {
  const inbox = await app(page, 'inbox-triage');
  await inbox.getByText('Forwarded event digest').click();
  await inbox.getByText(/Open example in Mail Authentication/).click();
  await expect(page.locator('[data-tool=mail-auth]')).toContainText('Forwarded event digest');
  const policy = await app(page, 'retention-planner');
  await expect(policy.getByText(/12 distinct dates/)).toBeVisible();
  await policy.getByText(/Open example in Backup Calendar/).click();
  await expect(page.locator('[data-tool=backup-calendar]')).toContainText('12 unique dates');
});
test('launcher shortcuts and the security practice folder lead to a local utility', async ({ page }) => {
  const body = await app(page, 'desktop-folder-security');
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  await page.getByRole('button', { name: 'Desktop tips and shortcuts' }).press('Enter');
  await expect(page.getByRole('complementary', { name: 'Using this desktop' })).toContainText('Alt+F1');
  await page.getByRole('button', { name: 'Close desktop tips' }).press('Enter');
  await body.getByRole('button', { name: 'Practice', exact: true }).click();
  await body.getByTitle('Publication Review').click();
  await page.getByRole('button', { name: 'Flag', exact: true }).click();
  await page.getByRole('button', { name: /Open local example · Image Privacy/ }).click();
  await expect(page.locator('[data-tool=image-privacy]')).toBeVisible();
});
