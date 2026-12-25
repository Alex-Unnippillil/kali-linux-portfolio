import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Page2048 from '../apps/2048';
import { getDailySeed } from '../utils/dailySeed';

jest.mock('../utils/dailySeed');

test('daily seed produces identical starting boards', async () => {
  (getDailySeed as jest.Mock).mockResolvedValue('abcd');
  const { container: c1 } = render(<Page2048 />);
  await waitFor(() => {
    const cells = Array.from(c1.querySelectorAll('.grid > div > div'));
    expect(cells.filter((el) => el.textContent).length).toBe(2);
  });
  const board1 = Array.from(c1.querySelectorAll('.grid > div > div')).map((el) => el.textContent);

  const { container: c2 } = render(<Page2048 />);
  await waitFor(() => {
    const cells = Array.from(c2.querySelectorAll('.grid > div > div'));
    expect(cells.filter((el) => el.textContent).length).toBe(2);
  });
  const board2 = Array.from(c2.querySelectorAll('.grid > div > div')).map((el) => el.textContent);

  expect(board2).toEqual(board1);
});

test('a daily game awards merge points and undo restores the next spawn', async () => {
  (getDailySeed as jest.Mock).mockResolvedValue('seed5');
  const { container } = render(<Page2048 />);
  const cells = () => Array.from(container.querySelectorAll('[data-value]'), tile => tile.getAttribute('data-value'));
  await waitFor(() => expect(cells().filter(n => n === '2')).toHaveLength(2));
  expect(screen.getByTestId('daily-score')).toHaveTextContent('0');
  const initial = cells();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(cells()).toEqual(initial);
  expect(screen.getByText('Undo')).toBeDisabled();
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(screen.getByTestId('daily-score')).toHaveTextContent('4');
  const moved = cells();
  expect(moved[0]).toBe('4');
  fireEvent.click(screen.getByText('Undo'));
  expect(cells()).toEqual(initial);
  expect(screen.getByTestId('daily-score')).toHaveTextContent('0');
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(cells()).toEqual(moved);
});

test('hard mode expires once and notation changes cannot extend the countdown', async () => {
  (getDailySeed as jest.Mock).mockResolvedValue('seed5');
  jest.useFakeTimers();
  try {
    await act(async () => { render(<Page2048 />); });
    fireEvent.click(screen.getByLabelText('Enable hard mode'));
    act(() => jest.advanceTimersByTime(2000));
    fireEvent.change(screen.getByLabelText('Tile notation'), { target: { value: 'hex' } });
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(screen.getByRole('status')).toHaveTextContent('Game over');
    fireEvent.click(screen.getByText('Restart'));
    expect(screen.queryByRole('status')).toBeNull();
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByRole('status')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
