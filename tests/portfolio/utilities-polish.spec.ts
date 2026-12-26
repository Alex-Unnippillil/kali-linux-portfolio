import { expect, test, type Page } from '@playwright/test';
import { controls } from '../workflow-controls';
import { utilityWorkflows } from '../utility-workflows';

async function utility(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const frame = page.locator('[data-window-state][id="' + id + '"]');
  await expect(frame).toBeVisible();
  return controls(frame);
}

test('clipboard keeps an unsaved draft on empty read', async ({ page }) => {
  const { label, click, body } = await utility(page, 'clipboard-manager');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => '' } }));
  await label('Clipboard text').fill('keep my draft');
  await click('Read clipboard');
  await expect(body).toContainText('clipboard has no text');
  await expect(label('Clipboard text')).toHaveValue('keep my draft');
});

test('enter a short hex color and recover from an invalid edit on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { body, label, click } = await utility(page, 'color-picker');
  await label('Hex color').fill('#f3a');
  await label('Hex color').press('Enter');
  await expect(body).toContainText('rgb(255, 51, 170)');
  await expect(label('Choose a color')).toHaveValue('#ff33aa');
  await label('Hex color').fill('123xyz');
  await click('Apply');
  await expect(body.getByRole('alert')).toBeVisible();
  await click('Choose #38BDF8');
  await expect(label('Choose a color')).toHaveValue('#38bdf8');
  await expect(label('Hex color')).toHaveValue('#38BDF8');
});

test('retype a password length with the keyboard', async ({ page }) => {
  const { label, button, click } = await utility(page, 'password_generator');
  const length = label('Manual entry');
  await length.clear();
  await length.pressSequentially('18');
  await click('Generate');
  await expect(label('Generated password')).toHaveValue(/^.{18}$/);
  await length.fill('2');
  await expect(button('Generate')).toBeDisabled();
  await expect(label('Generated password')).toHaveValue('');
});

test('paste a CIDR and correct a prefix outside the IPv4 range', async ({ page }) => {
  const { body, label } = await utility(page, 'subnet-calculator');
  await label('IPv4 address').fill('192.0.2.141/27');
  await expect(label('CIDR prefix')).toHaveValue('27');
  await expect(body).toContainText('5 host bits');
  await label('CIDR prefix').fill('33');
  await expect(body.getByRole('alert')).toBeVisible();
  await label('CIDR prefix').fill('0');
  await expect(body).toContainText('32 host bits');
});

test('countdown completion is announced while using the stopwatch', async ({ page }) => {
  const { body, click, label } = await utility(page, 'timer_stopwatch');
  await click('1 min');
  await expect(body.getByRole('timer')).toHaveText('01:00');
  await label('Minutes').fill('0');
  await label('Seconds').fill('1');
  await click('Start');
  await body.getByRole('tab', { name: 'Stopwatch' }).click();
  await click('Start');
  await expect(body.getByRole('status')).toContainText('Time is up!');
  await click('Lap');
  await click('Stop');
  await expect(body.getByRole('listitem')).toContainText('+00:');
});

test('calculator recovers from a failed variable assignment', async ({ page }) => {
  const { body, click, label } = await utility(page, 'calculator');
  await body.locator('.calculator[data-ready="true"]').waitFor();
  await label('variable name').fill('total');
  await label('Calculator display').fill('3+');
  await click('Store');
  await expect(body.getByRole('alert')).toBeVisible();
  await expect(label('variable name')).toHaveValue('total');
  await label('Calculator display').fill('3+7');
  await click('Store');
  await label('Calculator display').fill('total+5');
  await click('equals');
  await expect(label('Calculator display')).toHaveValue('15');
});

test('converter retains work and handles an unavailable file worker', async ({ page }) => {
  const { body, click, label } = await utility(page, 'converter');
  await label('Value in meter').fill('1250');
  await body.getByRole('tab', { name: 'Hash' }).click();
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }));
  await label('Choose a local file').setInputFiles({
    name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('test'),
  });
  await expect(body).toContainText('Unable to process this file');
  await label('Search converter tools').fill('no result');
  await click('Show all tools');
  await body.getByRole('tab', { name: 'Unit', exact: true }).click();
  await expect(label('Value in kilometer')).toHaveValue('1.25');
});

test('manual weather coordinates reject invalid latitude on Enter', async ({ page }) => {
  const { body, click, label } = await utility(page, 'weather');
  await click('Advanced');
  await label('City name').fill('Test location');
  await label('Longitude').fill('180');
  await label('Latitude').fill('91');
  await label('Latitude').press('Enter');
  await expect(body.getByRole('alert')).toContainText('latitude');
  await label('Latitude').fill('45');
  await label('Latitude').press('Enter');
  await expect(body.getByText('Test location', { exact: true })).toBeVisible();
});

test('weather widget preserves a default pin across reload', async ({ page }) => {
  const { label } = await utility(page, 'weather-widget');
  await page.evaluate(() => {
    localStorage.setItem('pinnedCity', 'London, United Kingdom');
    localStorage.setItem('lastCity', 'Tokyo');
  });
  await page.reload();
  await expect(label('Search city')).toHaveValue('London, United Kingdom');
});

test('quote favorites preserve selection and repeated imports survive reload', async ({ page }) => {
  const { label, click, body } = await utility(page, 'quote');
  const card = body.locator('#quote-card');
  await click('Next quote');
  const initial = await card.innerText();
  await click('Favorite');
  await expect(card).toHaveText(initial, { useInnerText: true });
  await label('Search quotes').press('ArrowRight');
  await expect(card).toHaveText(initial, { useInnerText: true });
  const input = label('Import custom quotes');
  const quotes = ['First quote from test', 'Second quote from test'];
  for (const content of quotes) {
    await input.setInputFiles({
      name: 'quotes.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify([{ content, author: 'Tester' }])),
    });
    await expect(body.getByRole('status')).toHaveText('Added 1 quote.');
    await expect(body.getByText(content + ' - Tester')).toBeVisible();
  }
  await page.reload();
  await label('Filter by author').fill('Tester');
  await expect(card).toContainText(quotes[0]);
  await click('Next quote');
  await expect(card).toContainText(quotes[1]);
  await input.setInputFiles({ name: 'quotes.json', mimeType: 'application/json', buffer: Buffer.from('bad json') });
  await expect(body.getByRole('status')).toContainText('Unable to read this file');
  await expect(card).toContainText(quotes[1]);
});

test('project gallery returns keyboard focus to the selected project', async ({ page }) => {
  const { label, button, body } = await utility(page, 'project-gallery');
  await label('Find a project').fill('crawler');
  const project = button('Web Crawler Studio');
  await project.click();
  await body.getByRole('button', { name: /Back to projects/ }).click();
  await expect(project).toBeFocused();
  await expect(label('Find a project')).toHaveValue('crawler');
});

test('FIGlet blocks stale downloads and handles an invalid width', async ({ page }) => {
  const { body, button, label } = await utility(page, 'figlet');
  await expect(button('Export PNG')).toBeDisabled();
  await label('Text to convert').fill('Preview');
  await expect(button('Export PNG')).toBeEnabled();
  await label('Width').fill('3');
  await expect(body.getByRole('alert')).toContainText('20 to 200');
  await expect(button('Export PNG')).toBeDisabled();
  await label('Width').fill('80');
  await expect(button('Export PNG')).toBeEnabled();
  await label('Text to convert').clear();
  await expect(label('ASCII preview')).toBeEmpty();
  await expect(button('Export text file')).toBeDisabled();
});

for (const recording of [false, true]) {
  test(`camera controls without a device and ${recording ? 'with' : 'without'} MediaRecorder`, async ({ page }) => {
    // Exercise both modes on every engine. No real device or permission prompt.
    await page.addInitScript(enabled => {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
      Object.defineProperty(window, 'MediaRecorder', {
        configurable: true,
        value: enabled ? class {
          constructor() { throw new Error('Recording must not start without a stream'); }
        } : undefined,
      });
    }, recording);
    await page.goto('/?app=camera');
    const frame = page.locator('[data-window-state][id="camera"]');
    await expect(frame).toBeVisible();
    await utilityWorkflows.camera(frame);
  });
}

test('capture options are usable without granting camera permission', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { label, button, click } = await utility(page, 'camera');
  await expect(button('Stop camera')).toBeDisabled();
  await click('Options');
  await label('Mirror photo').check();
  await label('Grid').check();
  await click('Options');
  await click('Options');
  await expect(label('Grid')).toBeChecked();
  await expect(label('Mirror photo')).toBeChecked();
});

test('QR generator clears the preview and prevents blank downloads', async ({ page }) => {
  const { body, label, button, click } = await utility(page, 'qr');
  await body.getByRole('button', { name: /generate/i }).click();
  await expect(button('Download PNG')).toBeDisabled();
  await label('QR content').fill('test');
  await expect(button('Download SVG')).toBeEnabled();
  await click('Clear content');
  await expect(button('Download PNG')).toBeDisabled();
  await expect(button('Download SVG')).toBeDisabled();
  await expect(body.getByAltText('Generated QR preview')).toHaveCount(0);
});

test('input event filter keeps its own last event and resets', async ({ page }) => {
  const { body, label, click } = await utility(page, 'input-lab');
  await label('Text').pressSequentially('hello');
  await label('Text').press('ArrowLeft');
  await click('Pause logging');
  await label('Filter events').selectOption('keydown');
  await expect(body).toContainText('Last event: keydown');
  await click('Show all events');
  await expect(label('Filter events')).toHaveValue('all');
  await expect(body.locator('code')).toContainText('caret');
});

test('ASCII editor exposes the current preset and guards empty history', async ({ page }) => {
  const { body, label, button, click } = await utility(page, 'ascii-art');
  const preset = body.getByRole('combobox', { name: /Preset/ });
  await preset.selectOption('binary');
  await label('Charset').fill('x.');
  await expect(preset).toHaveValue('custom');
  await click('Typing Mode');
  await expect(button('Undo')).toBeDisabled();
  await label('ASCII editor').fill('hello');
  await click('Undo');
  await expect(label('ASCII editor')).toHaveValue('');
  await click('Redo');
  await expect(label('ASCII editor')).toHaveValue('hello');
  await expect(button('Redo')).toBeDisabled();
});
