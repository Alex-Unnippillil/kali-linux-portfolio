import { test, expect, type Locator } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from '../data/desktopFolders';
import { utilityWorkflows } from './utility-workflows';
import { gameWorkflows } from './game-workflows';

const button = (frame: Locator, name: string | RegExp) =>
  frame.getByRole('button', { name, exact: typeof name === 'string' });

const scenarios: Record<string, (frame: Locator) => Promise<void>> = {
  ...gameWorkflows,
  ...utilityWorkflows,
  'desktop-folder-workspace': async frame => {
    await button(frame, 'Notepad').click();
    await expect(frame.page().getByLabel('Note content')).toBeVisible();
  },
  'desktop-folder-games': async frame => {
    await button(frame, '2048').click();
    await expect(frame.page().locator('[id="2048"]')).toBeVisible();
  },
  'desktop-folder-security': async frame => {
    await button(frame, 'Autopsy').click();
    await expect(frame.page().getByLabel('Case name')).toBeVisible();
  },
  'desktop-folder-utilities': async frame => {
    await button(frame, 'Calculator').click();
    await expect(frame.page().locator('[id="calculator"]')).toBeVisible();
  },
  about: async frame => {
    await frame.getByText('Education', { exact: true }).first().click();
    await expect(frame).toContainText(/university|college/i);
  },
  vscode: async frame => {
    await button(frame, 'Quick Open files').click();
    await expect(frame.getByRole('dialog')).toBeVisible();
  },
  contact: async frame => {
    const message = frame.getByLabel('Message', { exact: true });
    await message.fill('Local draft');
    await frame.getByLabel('Name', { exact: true }).fill('Test');
    await expect(message).toHaveValue('Local draft');
  },
  youtube: async frame => {
    await button(frame, 'Watch later').click();
    await expect(frame).toContainText(/saved|queue/i);
  },
  settings: async frame => {
    const search = frame.getByLabel('Search settings');
    await search.fill('wallpaper');
    await expect(frame).toContainText(/wallpaper/i);
    await search.clear();
    await expect(frame).toContainText('Overview');
  },
  files: async frame => {
    // Use the browser capability, not the rendered folder, to choose the expected mode.
    const opfs = await frame.page().evaluate(() => typeof navigator.storage?.getDirectory === 'function');
    await expect(frame.getByText(opfs ? 'Workspace mode' : 'Demo file system', { exact: true })).toBeVisible();
    const folder = button(frame, opfs ? 'unsaved' : 'Projects');
    await folder.click();
    if (!opfs) {
      await button(frame, 'portfolio-overview.md').click();
      await expect(frame.getByRole('heading', { name: 'Portfolio Highlights' })).toBeVisible();
    }
    await button(frame, 'Back').click();
    await expect(folder).toBeVisible();
    await expect(button(frame, 'Back')).toHaveCount(0);
  },
  trash: async frame => {
    await frame.getByLabel('Search trash items').fill('missing.txt');
    await frame.getByLabel('Sort trash items').selectOption({ label: 'Title (A-Z)' });
    await expect(frame).toContainText('Showing 0 of 0');
  },
  'resource-monitor': async frame => {
    await button(frame, 'Pause').click();
    await button(frame, 'Resume').click();
    await expect(button(frame, 'Pause')).toBeVisible();
  },
  'plugin-manager': async frame => {
    await button(frame, 'Install').click();
    await button(frame, 'Run demo').click();
    await expect(frame).toContainText('content');
    frame.page().once('dialog', dialog => dialog.accept());
    await button(frame, 'Uninstall demo').click();
    await expect(button(frame, 'Install')).toBeVisible();
  },
  autopsy: async frame => {
    await frame.getByLabel('Case name').fill('Local sample');
    await button(frame, 'Create Case').click();
    await expect(frame).toContainText('Local sample');
  },
  'ble-sensor': async frame => {
    const filter = frame.getByLabel(/Filter Bluetooth/);
    await filter.fill('sample');
    await expect(filter).toHaveValue('sample');
    await expect(frame).toContainText('0 services');
  },
  beef: async frame => {
    await button(frame, 'Next').click();
    await expect(frame).toContainText('2 / 8');
    await button(frame, 'Prev').click();
    await expect(frame).toContainText('1 / 8');
  },
  'evidence-vault': async frame => {
    await button(frame, 'Add Note').click();
    await frame.getByLabel('Note title', { exact: true }).fill('Lab note');
    await frame.getByLabel('Note content', { exact: true }).fill('Local only');
    await frame.getByLabel('Tags', { exact: true }).fill('Research');
    await button(frame, 'Save note').click();
    await expect(frame.getByRole('heading', { name: 'Lab note' })).toBeVisible();
    await expect(frame.getByText('Local only', { exact: true })).toBeVisible();
    await expect(button(frame, 'Research')).toBeVisible();
  },
  reaver: async frame => {
    await button(frame, 'Next').click();
    await expect(frame).toContainText('M2:');
    await button(frame, 'Previous').click();
    await expect(frame).toContainText('M1:');
  },
  radare2: async frame => {
    await button(frame, 'Next').click();
    await expect(frame).toContainText('S2:');
    await button(frame, 'Close').click();
    await expect(button(frame, 'Help')).toBeVisible();
  },
  ghidra: async frame => {
    await frame.getByLabel('Search symbols').fill('helper');
    await expect(button(frame, 'helper')).toBeVisible();
    await expect(button(frame, 'start')).toHaveCount(0);
    await button(frame, 'helper').click();
  },
  'recon-ng': async frame => {
    await frame.getByText('Reports', { exact: true }).first().click();
    await expect(frame).toContainText(/report template|export|report name/i);
  },
  nessus: async frame => {
    await button(frame, 'Start offline demo').click();
    await expect(frame).toContainText('Plugin Feed');
    await expect(button(frame, 'Start offline demo')).toHaveCount(0);
    await button(frame, 'Add Job').click();
    await expect(frame).toContainText('Enter a scan ID and a schedule');
    await frame.getByLabel('Scan ID').fill('practice');
    await frame.getByLabel('Scan schedule').fill('weekly');
    await button(frame, 'Add Job').click();
    await expect(frame).toContainText('Scan practice - weekly');
    const xml = '<NessusClientData_v2><Report>' +
      '<ReportHost name="one"><ReportItem pluginID="5" pluginName="Example A" /></ReportHost>' +
      '<ReportHost name="two"><ReportItem pluginID="5" pluginName="Example B" /></ReportHost>' +
      '</Report></NessusClientData_v2>';
    await frame.getByLabel('Upload Nessus XML').setInputFiles({
      name: 'sample.xml', mimeType: 'application/xml', buffer: Buffer.from(xml),
    });
    const first = frame.getByRole('row').filter({ hasText: 'Example A' });
    const second = frame.getByRole('row').filter({ hasText: 'Example B' });
    await button(first, 'False Positive').click();
    await first.getByLabel('False positive reason').fill('Training example');
    await button(first, 'Submit').click();
    await expect(first).toContainText('Marked');
    await expect(second).not.toContainText('Marked');
    await button(first, 'Unmark').click();
    await expect(button(first, 'False Positive')).toBeVisible();
  },
  openvas: async frame => {
    await button(frame, 'Load demo report').click();
    await expect(frame).toContainText('Report ready. 4 findings.');
    await expect(frame.getByRole('link', { name: 'Download summary' })).toHaveAttribute('href', /^blob:/);
    await frame.getByRole('tab', { name: 'HIPAA' }).click();
    await expect(frame.getByLabel('Policy Name')).toHaveValue('HIPAA');
  },
  'security-tools': async frame => {
    await button(frame, 'Enter Lab').click();
    await button(frame, 'Enable').click();
    await frame.getByText('Suricata Logs', { exact: true }).first().click();
    await expect(frame).toContainText(/alert|event/i);
    await button(frame, 'YARA Tester').click();
    const rule = frame.getByLabel('Edit YARA rule');
    await button(frame, 'Scan').click();
    await expect(frame).toContainText('matched sample.txt');
    await rule.fill((await rule.inputValue()).replace('MALWARE', 'absent text'));
    await expect(frame).not.toContainText('matched sample.txt');
    await button(frame, 'Scan').click();
    await expect(frame).toContainText('No matches');
    await rule.fill('');
    await button(frame, 'Scan').click();
    await expect(frame).toContainText('Use the example format');
  },
  kismet: async frame => {
    await button(frame, /enable lab mode/i).click();
    await expect(frame).toContainText(/lab mode on|disable lab mode/i);
  },
  ettercap: async frame => {
    const step = button(frame, 'Next Step');
    const before = await frame.innerText();
    await step.click();
    await expect.poll(() => frame.innerText()).not.toBe(before);
    await button(frame, 'Restart Lab').click();
    await expect(step).toBeEnabled();
  },
  volatility: async frame => {
    const before = await frame.innerText();
    await frame.getByText('DLLs', { exact: true }).first().click();
    await expect.poll(() => frame.innerText()).not.toBe(before);
  },
  nikto: async frame => {
    const download = frame.page().waitForEvent('download');
    await button(frame, 'Export HTML').click();
    expect((await download).suggestedFilename()).toMatch(/\.html$/);
  },
  'mimikatz/offline': async frame => {
    const sample = button(frame, /workstation snapshot/i);
    const before = await frame.innerText();
    await sample.click();
    await expect.poll(() => frame.innerText()).not.toBe(before);
  },
  mimikatz: async frame => {
    const before = await frame.innerText();
    await frame.getByRole('tab', { name: 'Tickets' }).click();
    await expect(frame.getByRole('tab', { name: 'Tickets' })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => frame.innerText()).not.toBe(before);
  },
  'msf-post': async frame => {
    await expect(frame.getByRole('checkbox').first()).toBeDisabled();
    const group = frame.locator('summary').first();
    await group.click();
    await expect(frame.locator('details').first()).toHaveAttribute('open', '');
    await group.click();
    await expect(frame.locator('details').first()).not.toHaveAttribute('open', '');
  },
  hydra: async frame => {
    const label = frame.getByLabel('Target host');
    await label.fill('Training label');
    await expect(label).toHaveValue('Training label');
    await label.clear();
    await expect(label).toHaveValue('');
  },
  dsniff: async frame => {
    const download = frame.page().waitForEvent('download');
    await button(frame, /export summary/i).click();
    expect((await download).suggestedFilename()).toBeTruthy();
  },
};

for (const id of ['wireshark', 'metasploit', 'nmap-nse', 'hashcat', 'john']) {
  scenarios[id] = async frame => {
    await button(frame, 'About this tool').click();
    await expect(button(frame, 'Hide')).toHaveAttribute('aria-expanded', 'true');
    await button(frame, 'Hide').click();
    await expect(button(frame, 'About this tool')).toHaveAttribute('aria-expanded', 'false');
    if (id === 'metasploit') {
      await button(frame, 'Run Demo').click();
      await expect(frame).toContainText('Demo complete.');
      await button(frame, 'Replay Mock Exploit').click();
      await expect(frame.getByRole('progressbar')).toBeVisible();
      await button(frame, 'Cancel replay').click();
      await expect(frame.getByRole('progressbar')).toHaveCount(0);
    }
  };
}

test('each registered launch target has an interaction scenario', () => {
  const targets = DEFAULT_DESKTOP_FOLDERS.flatMap(({ id, items }) => [id, ...items]);
  expect(Object.keys(scenarios).sort()).toEqual(targets.sort());
});

for (const [id, interact] of Object.entries(scenarios)) {
  test(`desktop workflow for ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.goto('/?app=' + encodeURIComponent(id));
    const frame = page.locator(`[id="${id}"][data-window-state]`);
    await expect(frame).toBeVisible();
    if (id !== 'settings') {
      await expect(frame.locator('.windowMainScreen > *').first()).toBeAttached();
      await expect(frame.getByText(/^Loading .+\.\.\.$/)).toHaveCount(0);
    }
    await interact(frame);
    expect(errors).toEqual([]);
  });
}

test('Trash follows new closures without stealing search keys and restores from a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/?app=trash');
  const frame = page.locator('#trash[data-window-state]');
  await expect(frame.getByText('Trash is empty')).toBeVisible();
  const body = frame.locator('.windowMainScreen');
  await expect.poll(() => body.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await button(frame, 'Window minimize').click();
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  const launcher = page.getByTestId('whisker-menu-dropdown');
  await launcher.getByRole('searchbox').fill('About Alex');
  await button(launcher.getByTestId('whisker-menu-app-list'), 'About Alex').click();
  const about = page.locator('#about[data-window-state]');
  await button(about, 'Window close').click();
  await expect(about).toHaveCount(0);
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  const menu = page.getByTestId('whisker-menu-dropdown');
  await menu.getByRole('searchbox').fill('Trash');
  await button(menu.getByTestId('whisker-menu-app-list'), 'Trash').click();
  const item = button(frame, /About Alex/);
  await item.click();
  const search = frame.getByLabel('Search trash items');
  await search.pressSequentially('r');
  await expect(search).toHaveValue('r');
  await search.press('Backspace');
  await item.focus();
  page.once('dialog', dialog => dialog.accept());
  await item.press('Enter');
  await expect(about).toBeVisible();
  await expect(frame.getByText('Trash is empty')).toBeVisible();
});

for (const [width, height] of [[1366, 768], [390, 844]]) {
  test(`Calculator opens with display and keypad in view at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?app=calculator');
    const frame = page.locator('#calculator[data-window-state]');
    const display = frame.getByLabel('Calculator display');
    await expect(frame.locator('.calculator')).toHaveAttribute('data-ready', 'true');
    await expect(display).toBeInViewport({ ratio: 1 });
    for (const key of ['zero', 'seven', 'equals']) {
      await expect(button(frame, key)).toBeInViewport({ ratio: 1 });
    }
    for (const key of ['six', 'multiply', 'seven', 'equals']) {
      await button(frame, key).click();
    }
    await expect(display).toHaveValue('42');
    await expect(display).toBeInViewport({ ratio: 1 });
  });
}
