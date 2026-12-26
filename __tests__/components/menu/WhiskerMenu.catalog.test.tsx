import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import apps from '../../../apps.config';
import WhiskerMenu from '../../../components/menu/WhiskerMenu';
import { categoriesFor, indexLauncher } from '../../../components/menu/launcherCatalog';

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Applications menu' }));
const options = () => within(screen.getByTestId('whisker-menu-app-list'));
const input = () => screen.getByRole('searchbox', { name: 'Search applications' });
const category = (name: string) => screen.getByRole('option', { name });

afterEach(() => {
  localStorage.removeItem('whisker-menu-category');
  localStorage.removeItem('launcherFavorites');
});

it('indexes every registry entry by title and canonical ID without loading any app', () => {
  const catalog = indexLauncher(apps);
  expect(catalog.items.map(item => item.id).sort()).toEqual(apps.map(app => app.id).sort());
  const grouped = categoriesFor('usual').filter(item => item.matches && item.id !== 'usual');
  const misplaced = catalog.items.filter(entry => !grouped.some(item => item.matches?.(entry)));
  expect(misplaced).toEqual([]);
  for (const app of apps) {
    expect(catalog.search(app.id)[0].id).toBe(app.id);
    expect(catalog.search(app.title)[0].id).toBe(app.id);
    expect(typeof app.screen).toBe('function');
  }
});

it('dispatches every registered app and folder through the desktop launch contract', () => {
  const dispatched: string[] = [];
  const receive = (event: Event) => dispatched.push((event as CustomEvent<string>).detail);
  window.addEventListener('open-app', receive);
  const { container } = render(<WhiskerMenu />);
  const trigger = screen.getByRole('button', { name: 'Applications menu' });
  try {
    for (const app of apps) {
      fireEvent.click(trigger);
      const field = container.querySelector('input[type=search]')!;
      fireEvent.change(field, { target: { value: app.id } });
      fireEvent.keyDown(field, { key: 'Enter' });
    }
    expect(dispatched).toEqual(apps.map(app => app.id));
  } finally {
    window.removeEventListener('open-app', receive);
  }
}, 20000);

it('preserves runtime entries and canonicalizes legacy aliases, duplicates and stale IDs', () => {
  const runtime = { id: 'extra', title: 'Extra', aliases: ['Other name'], icon: '/app.svg' };
  const legacy = { id: 'reconng', title: 'Old name', icon: '/app.svg' };
  const catalog = indexLauncher([...apps, runtime, legacy]);
  expect(catalog.resolve(['reconng', 'stale', 'recon-ng']).map(item => item.title)).toEqual(['Recon-ng']);
  expect(catalog.search('other name')[0].id).toBe('extra');
});

it('searches descriptions, tags and aliases globally, then dispatches the canonical ID', () => {
  render(<WhiskerMenu />);
  open();
  fireEvent.click(category('Usual Applications'));
  fireEvent.click(category('Utilities'));
  expect(options().getByRole('button', { name: 'Clipboard Manager' })).toBeVisible();
  expect(options().getByRole('button', { name: 'Color Picker' })).toBeVisible();
  fireEvent.click(category('Games'));
  expect(options().getByRole('button', { name: 'Physics Lab' })).toBeVisible();
  expect(options().getByRole('button', { name: 'Snake' })).toBeVisible();
  for (const [term, title] of [
    ['bundled PCAP', 'Wireshark'], ['twitter', 'X'], ['file manager', 'Files'],
    ['Phaser Matter', 'Physics Lab'], ['colour picker', 'Color Picker'], ['reconng', 'Recon-ng'],
  ]) {
    fireEvent.change(input(), { target: { value: term } });
    expect(options().getByRole('button', { name: title })).toBeVisible();
  }
  const onOpen = jest.fn();
  window.addEventListener('open-app', onOpen, { once: true });
  fireEvent.keyDown(input(), { key: 'Enter' });
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ detail: 'recon-ng' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('retains ordered favorites and clears a search when selecting a category', () => {
  localStorage.setItem('launcherFavorites', JSON.stringify(['terminal', 'unknown', 'terminal']));
  render(<WhiskerMenu />);
  open();
  expect(options().getAllByRole('listitem')).toHaveLength(1);
  fireEvent.change(input(), { target: { value: 'Snake' } });
  fireEvent.click(options().getByRole('button', { name: 'Actions for Snake' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));
  fireEvent.click(category('Favorites'));
  expect(input()).toHaveValue('');
  fireEvent.contextMenu(options().getByRole('button', { name: 'Snake' }));
  fireEvent.click(screen.getByRole('button', { name: 'Move up in Favorites' }));
  expect(JSON.parse(localStorage.getItem('launcherFavorites')!)).toEqual(['snake', 'terminal']);
  fireEvent.keyDown(input(), { key: 'Escape' });
  open();
  expect(options().getAllByRole('listitem')[0]).toHaveTextContent('Snake');
  fireEvent.contextMenu(options().getByRole('button', { name: 'Snake' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove from Favorites' }));
  expect(JSON.parse(localStorage.getItem('launcherFavorites')!)).toEqual(['terminal']);
  expect(options().getByRole('button', { name: 'Terminal' })).toHaveFocus();
});

it('supports keyboard traversal through categories, results and actions', () => {
  render(<WhiskerMenu />);
  fireEvent.keyDown(window, { key: 'Escape', ctrlKey: true });
  expect(input()).toHaveFocus();
  fireEvent.keyDown(category('Favorites'), { key: 'End' });
  expect(category('16 - Services and Other Tools')).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  expect(category('Favorites')).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
  const terminal = options().getByRole('button', { name: 'Terminal' });
  expect(terminal).toHaveFocus();
  fireEvent.keyDown(terminal, { key: 'F10', shiftKey: true });
  expect(screen.getByRole('button', { name: 'Remove from Favorites' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(terminal).toHaveFocus();
  fireEvent.keyDown(terminal, { key: 'ArrowLeft' });
  expect(category('Favorites')).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Applications menu' })).toHaveFocus();
});
