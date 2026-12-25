import { act, fireEvent, render, screen } from '@testing-library/react';
import TimerStopwatch from '../apps/timer_stopwatch';

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const tick = (time: number) => act(() => { jest.advanceTimersByTime(time); });
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

it('validates duration, resumes partial seconds, finishes once and resets', () => {
  render(<TimerStopwatch />);
  const seconds = screen.getByLabelText('Seconds');
  fireEvent.change(seconds, { target: { value: '60' } });
  expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  expect(screen.getByRole('alert')).toBeVisible();
  fireEvent.change(seconds, { target: { value: '3' } });
  click('Start');
  tick(1450);
  click('Stop');
  expect(screen.getByText('00:02')).toBeVisible();
  tick(5000);
  click('Resume');
  tick(1550);
  expect(screen.getByRole('timer')).toBeVisible();
  expect(screen.getByRole('timer')).toHaveTextContent('00:00');
  expect(screen.getByText(/time is up/i)).toBeVisible();
  click('Reset');
  expect(screen.getByText('00:03')).toBeVisible();
});

it('keeps clocks independent, clears laps and releases timers on close and reopen', () => {
  const { unmount } = render(<TimerStopwatch />);
  click('Start');
  fireEvent.click(screen.getByRole('tab', { name: 'Stopwatch' }));
  expect(screen.getByRole('button', { name: 'Lap' })).toBeDisabled();
  click('Start');
  tick(1100);
  click('Lap');
  expect(screen.getByText('Lap 1: 00:01')).toBeVisible();
  click('Reset');
  expect(screen.queryByRole('listitem')).toBeNull();
  click('Start');
  fireEvent.click(screen.getByRole('tab', { name: 'Timer' }));
  expect(screen.getByText('00:29')).toBeVisible();
  unmount();
  expect(jest.getTimerCount()).toBe(0);
  render(<TimerStopwatch />);
  click('Start');
  tick(2000);
  expect(screen.getByText('00:28')).toBeVisible();
});
