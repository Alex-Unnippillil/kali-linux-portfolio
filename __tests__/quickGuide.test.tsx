import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import apps from '../apps.config';
import Window from '../components/base/window';
import { getAppGuide } from '../data/appGuides';
import { toolkit } from '../data/toolkit';

it('covers the live registry, including tools, labs, folders and slash IDs', () => {
  const missing = apps.filter(({ id }) => {
    const entry = getAppGuide(id);
    return !entry?.start.trim() || !entry.tip.trim() || entry.start === entry.tip;
  });
  expect(missing.map(({ id }) => id)).toEqual([]);
  expect(getAppGuide('mimikatz/offline')?.start).toMatch(/packaged datasets/);
  expect(getAppGuide('new-folder-work')?.start).toMatch(/shortcut/);
  for (const tool of toolkit) {
    expect(getAppGuide(tool.id)).toEqual({ start: tool.description, tip: tool.tip });
  }
  expect(getAppGuide('toString')).toBeUndefined();
  expect(getAppGuide('unknown')).toBeUndefined();
});

const props = {
  id: 'notepad',
  title: 'Notepad',
  icon: '/themes/Yaru/apps/gedit.png',
  isFocused: true,
  focus: jest.fn(),
  hasMinimised: jest.fn(),
  closed: jest.fn(),
  openApp: jest.fn(),
  screen: (_folder: unknown, _open: unknown, _context: unknown, meta: { isFocused: boolean }) =>
    <input aria-label="Note text" data-app-focused={meta.isFocused} />,
};
const getTrigger = () => screen.getByRole('button', { name: 'Quick guide for Notepad' });
const getClose = () => screen.getByRole('button', { name: 'Close quick guide' });

afterEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

it('preserves app state, isolates keyboard shortcuts and restores focus on explicit close', () => {
  render(<Window {...props} />);
  const trigger = getTrigger();
  const editor = screen.getByRole('textbox', { name: 'Note text' });
  fireEvent.change(editor, { target: { value: 'Keep this note' } });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('complementary')).toBeNull();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(trigger.closest('[data-window-titlebar]')).not.toHaveAttribute('aria-grabbed', 'true');
  fireEvent.click(trigger);
  const guide = screen.getByRole('complementary', { name: 'Notepad quick guide' });
  expect(trigger).toHaveAttribute('aria-controls', guide.id);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  expect(guide).toHaveTextContent(getAppGuide('notepad')!.tip);
  expect(getClose()).toHaveFocus();
  expect(editor).toHaveAttribute('data-app-focused', 'false');
  const shortcut = jest.fn();
  window.addEventListener('keydown', shortcut);
  try {
    fireEvent.keyDown(getClose(), { key: '?' });
    fireEvent.keyDown(getClose(), { key: 'Escape' });
    expect(shortcut).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('keydown', shortcut);
  }
  expect(props.closed).not.toHaveBeenCalled();
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(guide).not.toBeInTheDocument();
  expect(editor).toHaveAttribute('data-app-focused', 'true');
  expect(editor).toHaveValue('Keep this note');
  fireEvent.click(trigger);
  fireEvent.click(getClose());
  expect(trigger).toHaveFocus();
});

it('declines dragging and maximization on the guide trigger and dismisses on outside input', () => {
  render(<Window {...props} />);
  const trigger = getTrigger();
  const frame = screen.getByRole('dialog', { name: 'Notepad' });
  fireEvent.mouseDown(trigger, { button: 0, clientX: 80, clientY: 80 });
  expect(frame).not.toHaveClass('react-draggable-dragging');
  fireEvent.mouseUp(trigger);
  fireEvent.doubleClick(trigger);
  expect(frame).not.toHaveAttribute('data-window-state', 'maximized');
  fireEvent.click(trigger);
  fireEvent.pointerDown(screen.getByRole('textbox'));
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).not.toHaveFocus();
});

it.each([{ minimized: true }, { inactive: true }, { isFocused: false }])(
  'dismisses the guide when window state changes to %j', (change) => {
    const { rerender } = render(<Window {...props} />);
    fireEvent.click(getTrigger());
    expect(getClose()).toHaveFocus();
    rerender(<Window {...props} {...change} />);
    rerender(<Window {...props} />);
    expect(getTrigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('complementary')).toBeNull();
  },
);

it('updates the menu favorites and launches a companion by ID only', () => {
  render(<Window {...props} />);
  localStorage.setItem('launcherFavorites', '[]');
  fireEvent.click(getTrigger());
  fireEvent.click(screen.getByText('Add to Favorites'));
  expect(localStorage.getItem('launcherFavorites')).toBe('["notepad"]');
  fireEvent.click(screen.getByText('Remove from Favorites'));
  expect(localStorage.getItem('launcherFavorites')).toBe('[]');
  const receive = jest.fn();
  window.addEventListener('open-app', receive, { once: true });
  fireEvent.click(screen.getByText('Redaction Desk'));
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({ detail: 'redaction-desk' }));
  expect(screen.queryByRole('complementary')).toBeNull();
});
