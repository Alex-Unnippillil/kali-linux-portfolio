import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Gomoku from '../components/apps/gomoku';

beforeEach(() => {
  localStorage.clear();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const cell = (r: number, c: number) =>
  screen.getByLabelText(`Place stone at row ${r}, column ${c}`);

test('AI replies once and releases input for the next turn', () => {
  render(<Gomoku />);
  fireEvent.click(cell(8, 8));
  expect(screen.getByText('AI is thinking…')).toBeVisible();
  act(() => { jest.advanceTimersByTime(500); });
  expect(screen.getByText('Black to move')).toBeVisible();
  expect(screen.getAllByLabelText(/Place stone/).filter(b => b.hasAttribute('disabled'))).toHaveLength(2);
});

test('a pending AI turn is cancelled when switching to a local match', () => {
  render(<Gomoku />);
  fireEvent.change(screen.getByLabelText('Side'), { target: { value: 'white' } });
  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'local' } });
  act(() => { jest.advanceTimersByTime(500); });
  expect(cell(8, 8)).toBeEnabled();
  for (let c = 1; c <= 5; c++) {
    fireEvent.click(cell(1, c));
    if (c < 5) fireEvent.click(cell(2, c));
  }
  expect(screen.getByText('Black wins!')).toBeVisible();
  expect(JSON.parse(localStorage.getItem('gomoku:stats')!).local.blackWins).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Reset Board' }));
  expect(cell(1, 1)).toBeEnabled();
});

test('a diagonal win reports both endpoints and the final move', () => {
  render(<Gomoku />);
  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'local' } });
  for (let c = 1; c <= 5; c++) {
    fireEvent.click(cell(c, c));
    if (c < 5) fireEvent.click(cell(7, c));
  }
  expect(screen.getByText('Last move E5')).toBeVisible();
  expect(screen.getByText(/Winning line (A1 to E5|E5 to A1)/)).toBeVisible();
});
