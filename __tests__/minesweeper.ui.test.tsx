import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Minesweeper from '../components/apps/minesweeper';
import { generateBoard } from '../games/minesweeper/generator';
import { serializeBoard } from '../games/minesweeper/save';
import { applyReveal, computeReveal, checkWin } from '../games/minesweeper/logic';

const saved = () => JSON.parse(localStorage.getItem('minesweeper-state')!);
const grid = () => screen.getByLabelText('Minesweeper grid');
const setup = (paused = false) => {
  const config = { size: 8, mines: 10 };
  const seed = 42;
  const board = generateBoard(seed, { ...config, startX: 7, startY: 7 });
  const mine = board.flat().findIndex((cell) => cell.mine);
  board.flat()[mine].flagged = true;
  localStorage.setItem('minesweeper-state', JSON.stringify({
    seed, config, board: serializeBoard(board), status: 'playing',
    flags: 1, paused, startTime: Date.now() - 15000, elapsed: 7,
  }));
  render(<Minesweeper />);
  for (let i = 0; i < Math.floor(mine / 8); i++) fireEvent.keyDown(grid(), { key: 'ArrowDown' });
  for (let i = 0; i < mine % 8; i++) fireEvent.keyDown(grid(), { key: 'ArrowRight' });
};

const originalWorker = global.Worker;

beforeEach(() => {
  Object.defineProperty(global, 'Worker', { value: undefined, writable: true, configurable: true });
  jest.useFakeTimers();
  localStorage.clear();
  const canvas = document.createElement('canvas').getContext('2d')!;
  canvas.strokeRect = jest.fn();
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvas);
});

afterEach(() => {
  global.Worker = originalWorker;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a flagged mine cannot be detonated by Enter', async () => {
  setup();
  await act(async () => { fireEvent.keyDown(grid(), { key: 'Enter' }); });
  expect(saved().status).toBe('playing');
  expect(saved().flags).toBe(1);
});

test('flag mode lets a primary tap flag a mine, then resets on a new game', () => {
  setup();
  const mode = screen.getByRole('button', { name: 'Flag mode' });
  fireEvent.click(mode);
  expect(mode).toHaveAttribute('aria-pressed', 'true');
  const canvas = grid();
  const rect = new DOMRect(0, 0, 320, 320);
  jest.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(rect);
  const nextMine = generateBoard(42, { size: 8, mines: 10, startX: 7, startY: 7 })
    .flat().map((tile, idx) => tile.mine ? idx : -1).filter(idx => idx >= 0)[1];
  const tap = (type: string) => {
    fireEvent(canvas, new MouseEvent(type, {
      button: 0, clientX: nextMine % 8 * 40 + 20, clientY: Math.floor(nextMine / 8) * 40 + 20, bubbles: true,
    }));
  };
  tap('pointerdown');
  tap('pointerup');
  expect(saved().flags).toBe(2);
  expect(saved().status).toBe('playing');
  fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
  expect(mode).toHaveAttribute('aria-pressed', 'false');
  expect(mode).toBeDisabled();
});

test('saved pause resumes from displayed elapsed time', () => {
  setup(true);
  fireEvent.keyDown(grid(), { key: 'p' });
  act(() => { jest.advanceTimersByTime(1000); });
  expect(saved().elapsed).toBeCloseTo(8, 1);
});

test('worker failure uses the flood engine and a late response cannot undo reset', async () => {
  const postMessage = jest.fn();
  const terminate = jest.fn();
  const worker = { postMessage, terminate, onmessage: jest.fn(), onerror: jest.fn() };
  Object.defineProperty(global, 'Worker', { value: jest.fn(() => worker) });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
  fireEvent.keyDown(grid(), { key: 'Enter' });
  await act(async () => { worker.onerror(); });
  expect(saved().board[0][0].slice(0, 2)).toEqual([0, 1]);
  fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
  fireEvent.keyDown(grid(), { key: 'Enter' });
  const { id } = postMessage.mock.calls[1][0];
  fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
  await act(async () => { worker.onmessage({ data: { id, cells: [[0, 0]] } }); });
  expect(saved().board).toBeNull();
  expect(terminate).toHaveBeenCalled();
});

test('unreadable sessions remain recoverable until the player explicitly starts again', () => {
  const raw = JSON.stringify({ board: [[null]], seed: 9, elapsed: 'invalid' });
  localStorage.setItem('minesweeper-state', raw);
  render(<Minesweeper />);
  expect(screen.getByText(/Save unavailable/)).toBeVisible();
  expect(localStorage.getItem('minesweeper-state')).toBe(raw);
  fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
  expect(saved().board).toBeNull();
});

test('an invalid share code preserves the active board', async () => {
  setup();
  const before = saved();
  fireEvent.change(screen.getByLabelText('Load seed or code'), { target: { value: 'bad-8-10-3' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Load' })); });
  expect(saved().board).toEqual(before.board);
  expect(saved().seed).toEqual(before.seed);
});

test('first click flood reaches the boundary, respects flags and requires all safe cells', () => {
  const board = generateBoard(13, { size: 8, mines: 10, startX: 7, startY: 7 });
  board[6][6].flagged = true;
  const { cells, hit } = computeReveal(board, [[7, 7]]);
  expect(hit).toBe(false);
  expect(cells.length).toBeGreaterThan(1);
  expect(cells).not.toContainEqual([6, 6]);
  const revealed = applyReveal(board, cells);
  revealed.flat().forEach((cell) => { if (!cell.mine && !cell.flagged) cell.revealed = true; });
  expect(checkWin(revealed)).toBe(false);
  revealed[6][6].revealed = true;
  revealed[6][6].flagged = false;
  expect(checkWin(revealed)).toBe(true);
});

test('focused cell description protects covered mines and reports revealed counts', async () => {
  setup();
  const board = generateBoard(42, { size: 8, mines: 10, startX: 7, startY: 7 }).flat();
  const mine = board.findIndex((cell) => cell.mine);
  const target = board.findIndex((cell) => !cell.mine && cell.adjacent > 0);
  const move = (delta: number, positive: string, negative: string) => {
    for (let i = 0; i < Math.abs(delta); i++) fireEvent.keyDown(grid(), { key: delta > 0 ? positive : negative });
  };
  fireEvent.focus(grid());
  expect(grid()).toHaveAccessibleDescription(/flagged/);
  move(Math.floor(target / 8) - Math.floor(mine / 8), 'ArrowDown', 'ArrowUp');
  move(target % 8 - mine % 8, 'ArrowRight', 'ArrowLeft');
  expect(grid()).toHaveAccessibleDescription(/covered/);
  await act(async () => { fireEvent.keyDown(grid(), { key: 'Enter' }); });
  expect(grid()).toHaveAccessibleDescription(new RegExp(board[target].adjacent + ' adjacent'));
});
