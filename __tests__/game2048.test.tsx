import React from 'react';
import { render, fireEvent, act, waitFor, cleanup } from '@testing-library/react';
import Game2048, { setSeed } from '../components/apps/2048';

// Mock Worker to prevent actual worker creation
jest.mock('../apps/games/rng', () => ({
  random: () => 0.8,
  reset: () => { },
  serialize: () => 'test-rng-state',
  deserialize: () => { },
}));

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  setSeed(1);
  window.localStorage.setItem('2048-seed', JSON.stringify(new Date().toISOString().slice(0, 10)));
  // Remove any lingering confetti containers
  document.querySelectorAll('div[style*="position: fixed"]').forEach(el => el.remove());
});

afterEach(() => {
  cleanup();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  // Clean up confetti and animations
  document.querySelectorAll('div[style*="position: fixed"]').forEach(el => el.remove());
  window.localStorage.clear();
});

test('merging two 2s creates one 4', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  window.localStorage.setItem('2048-score', '0');

  render(<Game2048 />);

  // Run pending timers to allow component to load from localStorage
  await act(async () => {
    jest.advanceTimersByTime(500);
  });

  // Trigger the key event
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
  });

  // Allow move animation and state updates
  await act(async () => {
    jest.advanceTimersByTime(500);
  });

  // After merging [2,2,0,0] left, result should be [4,0,0,0] with a new tile added
  const board = JSON.parse(window.localStorage.getItem('2048-board') || '[]');
  // Check first row has a 4 (merged tile)
  expect(board[0]).toEqual([4, 0, 0, 0]);
  expect(board.flat().filter(Boolean).sort()).toEqual([2, 4]);
});


test('merge triggers animation', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  const { container } = render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    jest.advanceTimersByTime(50);
  });
  expect(container.querySelector('[data-value="4"]')).toHaveClass('tile-merge');
});

test('score persists in localStorage', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  window.localStorage.setItem('2048-score', '0');
  render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    jest.advanceTimersByTime(300);
  });
  const score = window.localStorage.getItem('2048-score');
  expect(parseInt(score || '0', 10)).toBeGreaterThanOrEqual(4);
});

test('ignores browser key repeat events', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  const { getByText } = render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft', repeat: true });
    jest.advanceTimersByTime(100);
  });
  expect(getByText(/Moves: 0/)).toBeTruthy();
});



test('touch arrows merge tiles and Undo immediately restores the saved board', async () => {
  const initial = [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  localStorage.setItem('2048-board', JSON.stringify(initial));
  const { getByRole } = render(<Game2048 />);
  fireEvent(window, Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  const button = (name: string) => getByRole('button', { name, exact: true });
  const undo = button('Undo last move');
  expect(undo).toBeDisabled();
  expect(getByRole('group', { name: 'Move tiles' }).querySelectorAll('button')).toHaveLength(4);
  fireEvent.click(button('Move left'));
  expect(JSON.parse(localStorage.getItem('2048-board')!)[0][0]).toBe(4);
  expect(undo).toBeEnabled();
  fireEvent.click(undo);
  expect(JSON.parse(localStorage.getItem('2048-board')!)).toEqual(initial);
  expect(undo).toBeDisabled();
  fireEvent.click(button('Pause'));
  expect(button('Move right')).toBeDisabled();
  fireEvent.click(button('Resume'));
  expect(button('Move right')).toBeEnabled();
  fireEvent.click(button('Settings'));
  expect(getByRole('combobox', { name: /demo speed/i })).toBeVisible();
  expect(button('Export Settings')).toBeVisible();
  expect(button('Import Settings')).toBeVisible();
});

test('tracks moves and allows multiple undos', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  const { getByText } = render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  const initial = JSON.parse(window.localStorage.getItem('2048-board') || '[]');

  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
  });
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    jest.advanceTimersByTime(500);
  });
  expect(getByText(/Moves: 2/)).toBeTruthy();

  const undoBtn = getByText(/Undo/);
  await act(async () => {
    fireEvent.click(undoBtn);
    jest.advanceTimersByTime(100);
  });
  expect(getByText(/Moves: 1/)).toBeTruthy();

  await act(async () => {
    fireEvent.click(undoBtn);
    jest.advanceTimersByTime(100);
  });
  expect(getByText(/Moves: 0/)).toBeTruthy();
  expect(JSON.parse(localStorage.getItem('2048-board')!)).toEqual(initial);
});

test('undo restores the previous combo and tile arrangement', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0], [4, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
  ]));
  const { getByTestId, getByRole } = render(<Game2048 />);
  await act(async () => { jest.advanceTimersByTime(500); });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(getByTestId('combo-meter')).toHaveTextContent('Combo1');
  const saved = localStorage.getItem('2048-board');
  fireEvent.keyDown(window, { key: 'ArrowDown' });
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(getByTestId('combo-meter')).toHaveTextContent('Combo0');
  fireEvent.click(getByRole('button', { name: 'Undo last move' }));
  expect(getByTestId('combo-meter')).toHaveTextContent('Combo1');
  expect(localStorage.getItem('2048-board')).toBe(saved);
});

test('skin selection changes tile class', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  const { container, getByLabelText, getByRole } = render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  expect(container.querySelector('[data-value="2"]')).not.toHaveClass('from-pink-400');
  fireEvent.click(getByRole('button', { name: 'Settings' }));

  const select = getByLabelText('Skin');
  await act(async () => {
    fireEvent.change(select, { target: { value: 'neon' } });
    jest.advanceTimersByTime(100);
  });
  expect(container.querySelector('[data-value="2"]')).toHaveClass('from-pink-400');
});

test('ignores key repeats while a move is in progress', async () => {
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]));
  const { getByText } = render(<Game2048 />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
  });
  expect(getByText(/Moves: 1/)).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(500);
  });
  await act(async () => {
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    jest.advanceTimersByTime(100);
  });
  expect(getByText(/Moves: 2/)).toBeTruthy();
});


test('a blocked slide leaves moves, score and saved board unchanged', async () => {
  const board = [[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  localStorage.setItem('2048-board', JSON.stringify(board));
  const { getByText, getAllByRole } = render(<Game2048 />);
  await act(async () => { jest.advanceTimersByTime(500); });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(getByText('Moves: 0')).toBeVisible();
  expect(JSON.parse(localStorage.getItem('2048-board')!)).toEqual(board);
  expect(localStorage.getItem('2048-score')).toBe('0');
  expect(getAllByRole('row')).toHaveLength(4);
});

test('winning offers continued play and replay leaves the saved run intact', async () => {
  const board = [[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  localStorage.setItem('2048-board', JSON.stringify(board));
  const { getByRole, getByText, queryByText } = render(<Game2048 />);
  await act(async () => { jest.advanceTimersByTime(500); });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(getByText('You reached 2048!')).toBeVisible();
  fireEvent.click(getByRole('button', { name: 'Continue' }));
  act(() => { jest.advanceTimersByTime(500); });
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(queryByText('You reached 2048!')).toBeNull();
  const saved = localStorage.getItem('2048-board');
  expect(getByText('Moves: 2')).toBeVisible();
  fireEvent.click(getByRole('button', { name: 'Replay' }));
  expect(getByText('Moves: 0')).toBeVisible();
  act(() => { jest.advanceTimersByTime(5000); });
  expect(getByText('Moves: 2')).toBeVisible();
  expect(localStorage.getItem('2048-board')).toBe(saved);
  expect(localStorage.getItem('2048-score')).toBe('2048');
});

test('share run copies to clipboard', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });

  window.localStorage.setItem('2048-seed', JSON.stringify(today));
  window.localStorage.setItem('2048-board', JSON.stringify([
    [2, 4, 8, 0],
    [16, 32, 64, 128],
    [256, 512, 1024, 2048],
    [0, 0, 0, 4096],
  ]));
  window.localStorage.setItem('2048-score', '1234');

  const { getByRole } = render(<Game2048 />);

  await act(async () => {
    jest.advanceTimersByTime(500);
  });

  await act(async () => {
    fireEvent.click(getByRole('button', { name: 'Share run' }));
  });

  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
  const copied = writeText.mock.calls[0][0];
  expect(copied).toContain('2048 Daily');
  expect(copied).toContain(today);
  expect(copied).toContain('Score:');
  expect(copied).toContain('Moves:');
  expect(copied).toContain('Best:');
  const lines = copied.split('\n');
  expect(lines.length).toBeGreaterThanOrEqual(6);
  expect(lines.slice(-4)).toHaveLength(4);
});

test('share run does not throw without clipboard', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: undefined,
    configurable: true,
  });

  const { getByRole } = render(<Game2048 />);

  await act(async () => {
    jest.advanceTimersByTime(300);
  });

  await act(async () => {
    expect(() => {
      fireEvent.click(getByRole('button', { name: 'Share run' }));
    }).not.toThrow();
  });

  expect(getByRole('button', { name: 'Share run' })).toBeTruthy();
});
