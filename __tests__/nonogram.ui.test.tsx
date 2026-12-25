import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Nonogram from '../components/apps/nonogram';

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
