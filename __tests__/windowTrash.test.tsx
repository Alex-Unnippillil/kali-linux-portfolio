import { act, fireEvent, render, screen } from '@testing-library/react';
import Trash from '../components/apps/trash';
import { readWindowTrash, rememberClosedWindow } from '../utils/windowTrash';

const sample = { id: 'calculator', title: 'Calculator', closedAt: Date.now() };
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

test.each(['{', '{}', 'null', '[null]', '[{"id":1}]'])('preserves unreadable history %s', raw => {
  localStorage.setItem('window-trash', raw);
  render(<Trash openApp={jest.fn()} />);
  expect(screen.getByRole('alert')).toHaveTextContent('left unchanged');
  expect(rememberClosedWindow(sample)).toBe(false);
  expect(localStorage.getItem('window-trash')).toBe(raw);
});

test('a missing preview or storage quota cannot interrupt closing an app', () => {
  const write = jest.spyOn(Storage.prototype, 'setItem');
  write.mockImplementationOnce(() => { throw new Error('Quota exceeded'); });
  expect(rememberClosedWindow({ ...sample, image: 'large preview' })).toBe(true);
  expect(readWindowTrash()).toEqual([sample]);
  write.mockImplementation(() => { throw new Error('Storage blocked'); });
  expect(rememberClosedWindow(sample)).toBe(false);
  expect(readWindowTrash()).toEqual([sample]);
});

test('an open Trash updates after another window closes and filters expire stale selections', () => {
  const openApp = jest.fn();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const { rerender } = render(<Trash openApp={openApp} />);
  act(() => { rememberClosedWindow(sample); });
  const card = screen.getByRole('button', { name: /Calculator/ });
  fireEvent.click(card);
  const input = screen.getByLabelText('Search trash items');
  for (const key of ['r', 'Backspace', 'Enter']) fireEvent.keyDown(input, { key });
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'other' } });
  expect(screen.getByRole('button', { name: 'Restore' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '' } });
  rerender(<Trash openApp={openApp} windowMeta={{ isFocused: false, isMinimized: false }} />);
  fireEvent.keyDown(window, { key: 'Delete' });
  expect(confirm).not.toHaveBeenCalled();
  rerender(<Trash openApp={openApp} windowMeta={{ isFocused: true, isMinimized: false }} />);
  fireEvent.keyDown(screen.getByRole('button', { name: /Calculator/ }), { key: 'Enter' });
  expect(openApp).toHaveBeenCalledWith('calculator');
  expect(screen.getByText('Trash is empty')).toBeVisible();
  expect(readWindowTrash()).toEqual([]);
});

test('invalid retention falls back to 30 days and skips expired items', () => {
  localStorage.setItem('trash-purge-days', 'invalid');
  localStorage.setItem('window-trash', JSON.stringify([sample, { ...sample, closedAt: 0 }]));
  expect(readWindowTrash()).toEqual([sample]);
});
