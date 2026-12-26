import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Nonogram from '../components/apps/nonogram';
import { puzzles } from '../components/apps/nonogramUtils';

test('all artworks can be solved and advanced without guessing', () => {
  render(<Nonogram />);
  for (const _puzzle of puzzles) {
    for (let i = 0; i < 10 && !screen.queryByText('Puzzle solved!'); i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    }
    expect(screen.getByText('Puzzle solved!')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next puzzle' }));
    expect(screen.queryByText('Puzzle solved!')).toBeNull();
  }
});

test('keyboard marking, erasing and painting work when focused', () => {
  render(<Nonogram />);
  const canvas = screen.getByLabelText('Nonogram puzzle');
  fireEvent.focus(canvas);
  fireEvent.keyDown(canvas, { key: 'x' });
  fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
  expect(screen.getByText('Row 1, column 1, marked')).toBeInTheDocument();
  expect(canvas).toHaveAccessibleDescription(/marked.*Row clues [\d, ]+.*Column clues [\d, ]+/);
  fireEvent.keyDown(canvas, { key: 'x' });
  fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
  expect(screen.getByText('Row 1, column 1, empty')).toBeInTheDocument();
  fireEvent.keyDown(canvas, { key: ' ' });
  fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
  expect(screen.getByText('Row 1, column 1, painted')).toBeInTheDocument();
});

test('launches, pauses the clock, solves via hints and resets', () => {
  jest.useFakeTimers();
  try {
    render(<Nonogram />);
    act(() => { jest.advanceTimersByTime(2000); });
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => { jest.advanceTimersByTime(5000); });
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByText(/Time: 3s/)).toBeVisible();
    for (let i = 0; i < 25 && !screen.queryByText('Puzzle solved!'); i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    }
    expect(screen.getByText('Puzzle solved!')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByText('Puzzle solved!')).toBeNull();
    expect(screen.getByText(/Time: 0s/)).toBeVisible();
  } finally {
    jest.useRealTimers();
  }
});
