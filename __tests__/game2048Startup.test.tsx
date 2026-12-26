import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Game2048 from '../components/apps/2048';

jest.mock('../hooks/useIsTouchDevice', () => () => true);

const today = new Date().toISOString().slice(0, 10);
let originalStorage: PropertyDescriptor | undefined;

beforeEach(() => {
  originalStorage = Object.getOwnPropertyDescriptor(navigator, 'storage');
  localStorage.setItem('2048-seed', JSON.stringify(today));
  localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
  ]));
});

afterEach(() => {
  if (originalStorage) Object.defineProperty(navigator, 'storage', originalStorage);
  else Reflect.deleteProperty(navigator, 'storage');
  localStorage.clear();
});

function deferredRecord() {
  let complete!: (value: string) => void;
  let fail!: (reason: Error) => void;
  const data = new Promise<string>((resolve, reject) => { complete = resolve; fail = reject; });
  const write = jest.fn();
  const handle = {
    getFile: async () => ({ text: () => data }),
    createWritable: async () => ({ write, close: jest.fn() }),
  };
  const storage = { getDirectory: async () => ({ getFileHandle: async () => handle }) };
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  return { write, complete, fail };
}

test('a first tap merges immediately and a late larger daily record leaves the board alone', async () => {
  const { write, complete } = deferredRecord();
  render(<Game2048 />);
  const left = screen.getByRole('button', { name: 'Move left' });
  expect(left).toBeEnabled();
  fireEvent.click(left);
  const first = screen.getAllByRole('gridcell')[0];
  expect(first).toHaveAttribute('data-value', '4');
  await act(async () => { complete(JSON.stringify({ [today]: 512 })); });
  expect(first).toHaveAttribute('data-value', '4');
  expect(screen.getByText('Daily record: tile 512')).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

test('an early keyboard merge and undo retain the best tile and other dates', async () => {
  const { write, complete } = deferredRecord();
  render(<Game2048 />);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  const undo = screen.getByRole('button', { name: 'Undo last move' });
  expect(undo).toBeEnabled();
  fireEvent.click(undo);
  await act(async () => { complete(JSON.stringify({ earlier: 128, [today]: 2 })); });
  expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('data-value', '2');
  expect(screen.getByText('Daily record: tile 4')).toBeInTheDocument();
  expect(write).toHaveBeenCalledWith(JSON.stringify({ earlier: 128, [today]: 4 }));
});

test('a new day resets old progress even with a pending or unreadable record', async () => {
  const { fail, write } = deferredRecord();
  localStorage.setItem('2048-seed', JSON.stringify('1999-01-01'));
  localStorage.setItem('2048-score', '1024');
  localStorage.setItem('2048-moves', '40');
  localStorage.setItem('2048-best-score', '4096');
  render(<Game2048 />);
  expect(localStorage.getItem('2048-seed')).toBe(JSON.stringify(today));
  expect(localStorage.getItem('2048-score')).toBe('0');
  expect(localStorage.getItem('2048-moves')).toBe('0');
  await act(async () => { fail(new Error('Storage blocked')); });
  expect(localStorage.getItem('2048-best-score')).toBe('4096');
  expect(screen.getByRole('button', { name: 'Move left' })).toBeEnabled();
  expect(write).not.toHaveBeenCalled();
});
