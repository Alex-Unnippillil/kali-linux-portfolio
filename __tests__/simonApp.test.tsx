import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Simon from '../components/apps/simon';
import { padAt } from '../games/simon/logic';
import { playColorTone } from '../utils/audio';

jest.mock('../utils/audio', () => ({
  ...jest.requireActual('../utils/audio'),
  getAudioContext: () => ({ currentTime: 0 }),
  playColorTone: jest.fn(),
}));

describe('Simon playback', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    jest.clearAllMocks();
  });
  afterEach(() => { jest.useRealTimers(); });

  test('repeating the same pad has a visible gap and a full second flash', () => {
    const seed = Array.from({ length: 100 }, (_, i) => String(i)).find(
      value => padAt(value, 0) === padAt(value, 1),
    )!;
    localStorage.setItem('simon_seed', JSON.stringify(seed));
    render(<Simon />);
    const pad = screen.getAllByRole('button', { name: / pad$/ })[padAt(seed, 0)];
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => { jest.advanceTimersByTime(1000); });
    fireEvent.click(pad);
    act(() => { jest.advanceTimersByTime(270); });
    expect(pad).toHaveAttribute('data-lit', 'true');
    act(() => { jest.advanceTimersByTime(360); });
    expect(pad).not.toHaveAttribute('data-lit');
    act(() => { jest.advanceTimersByTime(260); });
    expect(pad).toHaveAttribute('data-lit', 'true');
    act(() => { jest.advanceTimersByTime(800); });
    expect(screen.getByText('Pad 1 of 2')).toBeVisible();
  });

  test('focus loss cancels waiting cues and unmount cannot start a new tone', () => {
    const { rerender, unmount } = render(<Simon />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    rerender(<Simon windowMeta={{ isFocused: false }} />);
    act(() => { jest.advanceTimersByTime(2000); });
    expect(playColorTone).not.toHaveBeenCalled();
    rerender(<Simon windowMeta={{ isFocused: true }} />);
    unmount();
    act(() => { jest.advanceTimersByTime(2000); });
    expect(playColorTone).not.toHaveBeenCalled();
  });
});

test('a slower cue setting keeps the opening pad in the next round', () => {
  jest.useFakeTimers();
  localStorage.clear();
  localStorage.setItem('simon_seed', JSON.stringify('slow'));
  try {
    render(<Simon />);
    const first = screen.getAllByRole('button', { name: / pad$/ })[padAt('slow', 0)];
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    press('Start');
    act(() => { jest.advanceTimersByTime(1000); });
    press('Settings');
    fireEvent.change(screen.getByLabelText('Cue speed'), { target: { value: '60' } });
    press('Close settings');
    fireEvent.click(first);
    act(() => { jest.advanceTimersByTime(700); });
    expect(first).toHaveAttribute('data-lit', 'true');
    act(() => { jest.advanceTimersByTime(1700); });
    expect(screen.getByText('Pad 1 of 2')).toBeVisible();
  } finally {
    jest.useRealTimers();
  }
});
