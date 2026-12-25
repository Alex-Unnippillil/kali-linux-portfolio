import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import apps from '../apps.config';
import { DEFAULT_DESKTOP_FOLDERS } from '../data/desktopFolders';
import { buildAppMetadata } from '../lib/appRegistry';
import ClipboardManager from '../components/apps/clipboard-manager';
import ColorPicker from '../apps/color_picker';

it('registers unique, launchable windows and places each app in a real folder', () => {
  const ids = apps.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  const shortcuts = DEFAULT_DESKTOP_FOLDERS.flatMap(({ items }) => items);
  expect([...shortcuts].sort()).toEqual(apps.filter((app) => !('isFolder' in app && app.isFolder)).map(({ id }) => id).sort());
  for (const app of apps) {
    expect(app.screen).toEqual(expect.any(Function));
    expect(app.title.trim()).not.toBe('');
    expect(fs.existsSync(path.join('public', app.icon))).toBe(true);
    expect(new URL(buildAppMetadata(app).path, 'https://example.test').searchParams.get('app')).toBe(app.id);
  }
});

it('reads the clipboard only on request, supports manual entry and forgets history on close', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const readText = jest.fn().mockRejectedValue(new Error('Permission denied'));
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { readText, writeText }, configurable: true });
  try {
    const { unmount } = render(<ClipboardManager />);
    expect(readText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Read clipboard'));
    await screen.findByText(/Paste into/);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'draft' } });
    fireEvent.click(screen.getByText('Copy text'));
    await screen.findByText('Copied.');
    expect(writeText).toHaveBeenCalledWith('draft');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'draft' }));
    expect(screen.getByRole('textbox')).toHaveValue('draft');
    unmount();
    render(<ClipboardManager />);
    expect(screen.queryByText('draft')).toBeNull();
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});

it('converts and recalls recent color swatches', () => {
  render(<ColorPicker />);
  fireEvent.change(screen.getByLabelText('Choose a color'), { target: { value: '#ff0080' } });
  expect(screen.getByText('rgb(255, 0, 128)')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Choose #38BDF8'));
  expect(screen.getByText('#38BDF8')).toBeVisible();
});
