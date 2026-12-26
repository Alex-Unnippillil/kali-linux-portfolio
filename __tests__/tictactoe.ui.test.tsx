import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import TicTacToe from '../components/apps/tictactoe';

test('computer opening is deferred while unfocused and cancelled by reset', () => {
  jest.useFakeTimers();
  try {
    const { rerender } = render(<TicTacToe />);
    fireEvent.click(screen.getByRole('button', { name: 'O' }));
    rerender(<TicTacToe windowMeta={{ isFocused: false }} />);
    act(() => { jest.advanceTimersByTime(500); });
    expect(screen.getByLabelText('Row 2, column 2, empty')).toBeDisabled();
    rerender(<TicTacToe windowMeta={{ isFocused: true }} />);
    act(() => { jest.advanceTimersByTime(500); });
    expect(screen.getByLabelText('Row 2, column 2, X')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Row 1, column 1, empty'));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    act(() => { jest.advanceTimersByTime(500); });
    expect(screen.getByText('Choose X or O')).toBeVisible();
  } finally {
    jest.useRealTimers();
  }
});

test('four-by-four cell labels follow the board and the most recent move', () => {
  render(<TicTacToe />);
  fireEvent.change(screen.getByLabelText('Board size'), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'X' }));
  fireEvent.click(screen.getByLabelText('Row 4, column 3, empty'));
  expect(screen.getByLabelText('Row 4, column 3, X')).toBeDisabled();
});
