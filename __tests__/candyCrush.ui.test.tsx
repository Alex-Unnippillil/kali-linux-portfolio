import seedrandom from 'seedrandom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { findFirstPossibleMove, findMatches } from '../components/apps/candy-crush-logic';
import CandyCrush from '../components/apps/candy-crush';

beforeEach(() => {
  localStorage.clear();
  jest.spyOn(Math, 'random').mockImplementation(seedrandom('candy-level'));
});

afterEach(() => {
  jest.restoreAllMocks();
});

const session = () => JSON.parse(localStorage.getItem('candy-crush:session')!);

test('a swipe swaps neighbors just once and cannot wrap across a row', () => {
  render(<CandyCrush />);
  const cells = screen.getAllByRole('button', { name: /gem at row/ });
  const swipe = (index: number, dx: number, dy: number) => {
    const dispatch = (name: string, x: number, y: number) => {
      const event = new MouseEvent(name, { bubbles: true, clientX: x, clientY: y });
      Object.assign(event, { pointerType: 'touch', pointerId: 42, isPrimary: true });
      fireEvent(cells[index], event);
    };
    dispatch('pointerdown', 100, 100);
    dispatch('pointerup', 100 + dx, 100 + dy);
  };
  swipe(7, 40, 0);
  expect(session().moves).toBe(0);
  const [a, b] = findFirstPossibleMove(session().board)!;
  swipe(a, (b % 8 - a % 8) * 40, (Math.floor(b / 8) - Math.floor(a / 8)) * 40);
  expect(session().moves).toBe(1);
  expect(session().score).toBeGreaterThan(0);
  expect(findMatches(session().board)).toHaveLength(0);
});

test('a scoring last move resolves before deciding whether the level was lost', () => {
  const first = render(<CandyCrush />);
  const state = session();
  first.unmount();
  localStorage.setItem('candy-crush:session', JSON.stringify({
    ...state, score: 730, targetScore: 750, moves: 23, movesLeft: 1, started: true,
  }));
  render(<CandyCrush />);
  const [a, b] = findFirstPossibleMove(state.board)!;
  const cells = screen.getAllByRole('button', { name: /gem at row/ });
  fireEvent.click(cells[a]);
  fireEvent.click(cells[b]);
  const next = session();
  expect(next.score).toBeGreaterThanOrEqual(760);
  expect(next.movesLeft).toBe(0);
  expect(next.levelComplete).toBe(true);
  expect(next.levelFailed).toBe(false);
  expect(findMatches(next.board)).toHaveLength(0);
});

test('a one-move booster victory resets both charges on the next level', () => {
  const first = render(<CandyCrush />);
  const initial = session();
  first.unmount();
  localStorage.setItem('candy-crush:session', JSON.stringify({ ...initial, score: 740, targetScore: 750 }));
  render(<CandyCrush />);
  fireEvent.click(screen.getByRole('button', { name: /Color Bomb/ }));
  expect(screen.getByRole('dialog', { name: 'Level complete' })).toHaveTextContent('in 1 move.');
  expect(session().boosters.colorBomb).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Continue to Level 2' }));
  expect(session()).toMatchObject({ level: 2, score: 0, moves: 0, boosters: { shuffle: 2, colorBomb: 1 } });
});

test('boosters consume one charge and one move each and leave a settled board', () => {
  render(<CandyCrush />);
  fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
  expect(session().boosters.shuffle).toBe(1);
  expect(findMatches(session().board)).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: /Color Bomb/ }));
  expect(session().score).toBeGreaterThan(0);
  expect(session().moves).toBe(2);
  expect(session().boosters.colorBomb).toBe(0);
  expect(findMatches(session().board)).toHaveLength(0);
});

test('keyboard selection can be canceled, then an adjacent swap costs one move', () => {
  render(<CandyCrush />);
  const cells = screen.getAllByRole('button', { name: /gem at row/ });
  const [a, b] = findFirstPossibleMove(session().board)!;
  const previous = global.PointerEvent;
  // Motion dispatches a synthetic pointer event even for Enter in a keyboard test.
  Object.defineProperty(global, 'PointerEvent', { value: MouseEvent, configurable: true });
  try {
    fireEvent.focus(cells[a]);
    fireEvent.keyDown(cells[a], { key: 'Enter' });
    expect(cells[a]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(cells[a], { key: 'Escape' });
    expect(cells[a]).toHaveAttribute('aria-pressed', 'false');
    expect(session().moves).toBe(0);
    fireEvent.keyDown(cells[a], { key: 'Enter' });
    fireEvent.keyDown(cells[a], { key: b === a + 1 ? 'ArrowRight' : 'ArrowDown' });
    fireEvent.keyDown(cells[b], { key: 'Enter' });
    expect(session().moves).toBe(1);
    expect(session().score).toBeGreaterThan(0);
  } finally {
    Object.defineProperty(global, 'PointerEvent', { value: previous, configurable: true });
  }
});
