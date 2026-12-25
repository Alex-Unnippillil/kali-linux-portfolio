import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import CheckersPage from '../../apps/checkers';

describe('Checkers guidance panel', () => {
  it('renders briefing copy and telemetry counters', () => {
    render(<CheckersPage />);

    expect(screen.getByText(/Match briefing/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Moves to draw/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Captured pieces/i).length).toBeGreaterThan(0);
  });

  it('plays a keyboard turn, waits for the computer and undoes both moves', () => {
    const canvas = document.createElement('canvas').getContext('2d')!;
    canvas.strokeRect = jest.fn();
    const context = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvas);
    jest.useFakeTimers();
    try {
      render(<CheckersPage />);
      const board = screen.getByLabelText('Checkers board');
      for (const key of ['Enter', 'ArrowUp', 'ArrowRight', 'Enter']) {
        fireEvent.keyDown(board, { key });
      }
      expect(screen.getByText(/Black's move/)).toBeVisible();
      act(() => { jest.advanceTimersByTime(400); });
      expect(screen.getByText(/Red's move/)).toBeVisible();
      expect(screen.getByText('Moves to draw: 38')).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(screen.getByText('Moves to draw: 40')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
      expect(screen.getByText('Choose a mint dot to move.')).toBeVisible();
    } finally {
      context.mockRestore();
      jest.useRealTimers();
    }
  });
});
