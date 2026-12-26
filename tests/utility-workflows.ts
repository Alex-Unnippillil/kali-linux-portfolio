import { expect } from '@playwright/test';
import { controls, type Workflows } from './workflow-controls';

export const utilityWorkflows: Workflows = {
  x: async (frame) => {
    const { body, button, label } = controls(frame);
    await button('Media').click();
    await expect(button('Media')).toHaveAttribute('aria-pressed', 'true');
    await label('Search loaded posts').fill('qqqzzznoresults');
    await expect(body.getByRole('button', { name: 'Copy post link' })).toHaveCount(0);
  },
  spotify: async (frame) => {
    const { body } = controls(frame);
    const player = body.getByTitle('Spotify playlist embed');
    await expect(player).toBeVisible();
    await expect(player).toHaveAttribute('src', /^https:\/\/open\.spotify\.com\/embed\/playlist\//);
  },
  sticky_notes: async (frame) => {
    const { button, label } = controls(frame);
    await button('Add Note').click();
    await label('Note text').fill('Sticky utility check');
    await button('Delete note').click();
    await button('Undo delete').click();
    await expect(label('Note text')).toHaveValue('Sticky utility check');
  },
  ssh: async (frame) => {
    const { body, button } = controls(frame);
    await button('New Tab').click();
    const tabs = body.getByRole('tab');
    await expect(tabs).toHaveCount(2);

    await body.getByRole('textbox', { name: 'Host *' }).fill('demo.example');
    await expect(body).toContainText('demo.example');

    await tabs.first().click();
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  },
  http: async (frame) => {
    const { body, button } = controls(frame);
    await button('New Tab').click();
    const tabs = body.getByRole('tab');
    await expect(tabs).toHaveCount(2);

    await body.getByRole('combobox', { name: 'Method' }).selectOption('POST');
    await body.getByRole('textbox', { name: 'URL' }).fill('https://demo.example/');
    await expect(body).toContainText('POST');
    await tabs.first().click();
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  },
  'html-rewriter': async (frame) => {
    const { body, label } = controls(frame);
    await label('Sample HTML').fill('<h1>Test</h1><p>utility</p>');
    await expect(body.getByRole('tabpanel')).toContainText('Rewritten Title');
    await expect(body.getByRole('tabpanel')).toContainText('utility');
    await body.getByRole('tab', { name: 'Diff' }).click();
    await expect(body.getByRole('tabpanel')).toBeVisible();
  },
  'serial-terminal': async (frame) => {
    const { body, button, label } = controls(frame);
    await label('Baud').selectOption('115200');
    await label('Auto-scroll output').uncheck();
    await expect(body).toContainText('Baud: 115200');
    await button('Clear Output').click();
  },
  qr: async (frame) => {
    const { body, label } = controls(frame);
    await body.getByRole('button', { name: /generate/i }).click();
    await label('QR content').fill('utility');
    await label('Invert colors').check();
    await expect(body.getByAltText('Generated QR preview')).toHaveAttribute('src', /^data:/);
  },
  'ascii-art': async (frame) => {
    const { body, page } = controls(frame);
    const pixel = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 32, 32);
      return c.toDataURL().split(',')[1];
    });
    await body.getByRole('combobox', { name: /Preset/ }).selectOption('binary');
    await body.locator('input[type=file]').setInputFiles({
      name: 'square.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pixel, 'base64'),
    });
    await expect(body.locator('pre').first()).toContainText(/[01]{4}/);
  },
  quote: async (frame) => {
    const { button, label } = controls(frame);
    await button('Next quote').click();
    await button('Favorite').click();
    await label('Filter by category').selectOption('favorites');
    await expect(label('Filter by category')).toHaveValue('favorites');
  },
  'input-lab': async (frame) => {
    const { button, label } = controls(frame);
    await label('Text').pressSequentially('input');
    await expect(button('Clear log')).toBeEnabled();
    await button('Pause logging').click();
    await button('Clear log').click();
    await expect(button('Clear log')).toBeDisabled();
  },
  'subnet-calculator': async (frame) => {
    const { body, label } = controls(frame);
    await label('IPv4 address').fill('192.0.2.141');
    await label('CIDR prefix').fill('27');
    await expect(body).toContainText('192.0.2.128');
    await expect(body).toContainText('192.0.2.159');
  },
  'screen-recorder': async (frame) => {
    const { button } = controls(frame);
    await button('Microphone Off').click();
    await button('Microphone On').click();
    await expect(button('Microphone Off')).toBeVisible();
  },
  terminal: async (frame) => {
    const { body, button } = controls(frame);
    await button('New Tab').click();
    await expect(body.getByRole('tab')).toHaveCount(2);
    await body.getByRole('tab', { name: 'Session 1' }).click();
    await button('Help').click();
    await expect(button('Close help')).toBeVisible();
    await button('Close help').click();
  },
  notepad: async (frame) => {
    const { page, button, label } = controls(frame);
    await button('New').click();
    await label('Note title').fill('Utility');
    await label('Note content').fill('Saved note');
    await button('Open note About Me').click();
    await button('Open note Utility').click();
    await expect(label('Note content')).toHaveValue('Saved note');
    await page.reload();
    await expect(label('Note content')).toHaveValue('Saved note');
  },
  'color-picker': async (frame) => {
    const { body, button, label } = controls(frame);
    await label('Choose a color').fill('#dc5c69');
    await expect(body).toContainText('rgb(220, 92, 105)');
    await button('Choose #38BDF8').click();
    await expect(label('Choose a color')).toHaveValue('#38bdf8');
  },
  'clipboard-manager': async (frame) => {
    const { body, page, button, label } = controls(frame);
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            if (!text) throw Error('empty');
          },
        },
      }),
    );
    await label('Clipboard text').fill('Browser test sample');
    await button('Copy text').click();
    await expect(body.getByRole('list')).toContainText('Browser test sample');
    await button('Clear history').click();
    await expect(body.getByRole('listitem')).toHaveCount(0);
  },
  weather: async (frame) => {
    const { body, button } = controls(frame);
    await button('Load demo cities').click();
    await expect(body).toContainText(/°C|°F/);
  },
  'project-gallery': async (frame) => {
    const { body, button, label } = controls(frame);
    await label('Find a project').fill('Kali Linux Portfolio');
    await button('Kali Linux Portfolio').click();
    await expect(body).toContainText('Architecture');
  },
  figlet: async (frame) => {
    const { page, label } = controls(frame);
    await label('Text to convert').fill('Test 123');
    await expect(label('ASCII preview')).not.toBeEmpty();
    await expect(label('ASCII preview')).toHaveCSS('font-size', '16px');
    await label('Layout').selectOption('smush');
    await label('Padding').fill('3');
    await expect(label('ASCII preview')).toHaveText(/^   /);
    await page.waitForURL(/pad=3/);
    expect(page.url()).toContain('app=figlet');
  },
  timer_stopwatch: async (frame) => {
    const { body, button, label } = controls(frame);
    await label('Seconds').fill('2');
    await button('Start').click();
    await expect(body.getByRole('status')).toContainText('Time is up!');
    await button('Reset').click();
    await body.getByRole('tab', { name: 'Stopwatch' }).click();
    await button('Start').click();
    await expect(body.getByRole('timer')).toHaveText('00:01');
    await button('Lap').click();
    await button('Stop').click();
    await expect(body.getByRole('listitem')).toContainText('Lap 1');
  },
  password_generator: async (frame) => {
    const { button, label } = controls(frame);
    await button('High security').click();
    await button('Generate').click();
    await expect(label('Generated password')).toHaveValue(/^.{20}$/);
    await label('Include numbers').uncheck();
    await expect(label('Generated password')).toHaveValue('');
  },
  camera: async (frame) => {
    const { body, button, label, page } = controls(frame);
    const { camera, recording } = await page.evaluate(() => ({
      camera: typeof navigator.mediaDevices?.getUserMedia === 'function',
      recording: typeof window.MediaRecorder === 'function',
    }));
    await label('Effects').selectOption('pixelate');
    await expect(label('Effects')).toHaveValue('pixelate');
    if (recording) {
      await button('Video').click();
      await expect(button('Record')).toBeDisabled();
      await button('Photo').click();
    } else {
      await expect(body.getByText('Video mode is unavailable in this browser (MediaRecorder missing).')).toBeVisible();
      await expect(button('Video')).toHaveCount(0);
      await expect(button('Record')).toHaveCount(0);
    }
    if (!camera) {
      await expect(body.getByText('Camera access is unavailable in this browser.')).toBeVisible();
      await expect(button('Start camera')).toBeDisabled();
    } else {
      await expect(button('Start camera')).toBeEnabled();
    }
    await expect(button('Shoot')).toBeDisabled();
    await expect(body.getByText('Camera off')).toBeVisible();
  },
  calculator: async (frame) => {
    const { body, button, label } = controls(frame);
    const display = label('Calculator display');
    await body.locator('.calculator[data-ready="true"]').waitFor();
    await display.fill('2*-(3+4)');
    await display.press('Enter');
    await expect(display).toHaveValue('-14');
    await button('toggle programmer mode').click();
    await label('Number base').selectOption('16');
    await display.fill('AF');
    await button('bitwise and').click();
    await button('three').click();
    await button('equals').click();
    await expect(display).toHaveValue('3');
  },
  todoist: async (frame) => {
    const { body, label } = controls(frame);
    await label('Quick add').fill('Plan Friday !1');
    await label('Quick add').press('Enter');
    const task = body.getByRole('listitem').filter({ hasText: 'Plan' }).first();
    await task.press('ArrowRight');
    await expect(body.getByRole('list', { name: 'Upcoming' })).toContainText('Plan');
    await label('Task title').fill('Wash towels');
    await label('Due date').fill('2026-03-09');
    await label('Recurring schedule').fill('every 2 weeks');
    await label('Task title').press('Enter');
    await body
      .getByRole('listitem')
      .filter({ hasText: 'Wash towels' })
      .first()
      .getByRole('checkbox')
      .click();
    await expect(body).toContainText('2026-03-23');
  },
  converter: async (frame) => {
    const { body, button, label } = controls(frame);
    await body.getByRole('tab', { name: 'Unit', exact: true }).click();
    await body.getByRole('combobox').first().selectOption('area');
    await body.getByRole('combobox').nth(1).selectOption('square mile');
    await body.getByRole('combobox').nth(2).selectOption('square foot');
    await label('Value in square mile').fill('1');
    await expect(label('Value in square foot')).toHaveValue('27878400');
    await button('Add favorite').click();
  },
  firefox: async (frame) => {
    const { body, button, label } = controls(frame);
    await button('Kali NetHunter').click();
    await expect(body.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeVisible();
    await button('Fill address with OffSec').click();
    await expect(label('Address bar')).toHaveValue(/offsec/);
  },
  'weather-widget': async (frame) => {
    const { body, button, label } = controls(frame);
    await label('Units').selectOption('imperial');
    await expect(body).toContainText('59°F');
    await button('Pin').click();
    await expect(button('Unpin')).toBeVisible();
  },
};
