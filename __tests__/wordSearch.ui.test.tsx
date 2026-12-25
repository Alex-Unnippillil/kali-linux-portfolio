import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import seedrandom from 'seedrandom';
import WordSearch, { generatePuzzle } from '../components/apps/word-search';

test.each(['tap', 'keyboard'])('%s selection accepts either endpoint first', async (input) => {
  window.history.replaceState({}, '', '/?seed=repeat&words=CODE&difficulty=easy');
  localStorage.clear();
  try {
    await act(async () => { render(<WordSearch />); });
    const { placements } = generatePuzzle(10, ['CODE'], seedrandom('repeat'), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    const { row, col, dx, dy } = placements.CODE;
    const letters = screen.getByLabelText('Letter grid');
    const select = (n: number) => {
      const cell = letters.children[(row + n * dy) * 10 + col + n * dx];
      if (input === 'tap') {
        fireEvent.mouseDown(cell);
        fireEvent.mouseUp(cell);
      } else {
        fireEvent.keyDown(cell, { key: 'Enter' });
      }
    };
    select(3);
    expect(screen.getByText('Select the last letter.')).toBeVisible();
    select(0);
    expect(screen.getByText('Puzzle solved!')).toBeVisible();
    expect(screen.getByText('Streak: 1')).toBeVisible();
  } finally {
    window.history.replaceState({}, '', '/');
  }
});

test('permalink preserves the puzzle and timed mode records elapsed seconds', async () => {
  window.history.replaceState({}, '', '/?seed=repeat&words=CODE&challenge=1&limit=60&difficulty=medium');
  localStorage.clear();
  jest.useFakeTimers();
  try {
    await act(async () => { render(<WordSearch />); });
    const { grid, placements } = generatePuzzle(12, ['CODE'], seedrandom('repeat'), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    const letters = screen.getByLabelText('Letter grid');
    expect(letters.textContent).toEqual(grid.flat().join(''));
    act(() => { jest.advanceTimersByTime(3000); });
    expect(screen.getByText('Time: 57s')).toBeVisible();
    const { row, col, dx, dy } = placements.CODE;
    const cell = (n: number) => letters.children[(row + n * dy) * 12 + col + n * dx];
    fireEvent.mouseDown(cell(0));
    fireEvent.mouseEnter(cell(3));
    fireEvent.mouseUp(cell(3));
    expect(screen.getByText('Puzzle solved!')).toBeVisible();
    expect(screen.getByText(/Best: 3s/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'es' } });
    expect(screen.getByText('Found: 0/8')).toBeVisible();
    act(() => { jest.advanceTimersByTime(2000); });
    expect(screen.getByText('Time: 58s | Best: 3s')).toBeVisible();
  } finally {
    window.history.replaceState({}, '', '/');
    jest.useRealTimers();
  }
});
