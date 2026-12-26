import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import LaneRunner, { bankFrame } from '../components/apps/lane-runner';

const button = (name) => screen.getByRole('button', { name });
const advance = (ms) => act(() => jest.advanceTimersByTime(ms));
const expectReady = () => {
  expect(button('Play')).toHaveAccessibleDescription(/Tap a lane, swipe or use ← → to start/);
  expect(screen.getByText('Score: 0')).toBeVisible();
  expect(screen.getByText('Lives: 3')).toBeVisible();
};

let context;
beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  context = document.createElement('canvas').getContext('2d');
  jest.spyOn(context, 'translate');
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each([true, false])('waiting through help, resume and restart costs no lives (reduced motion %s)', async (reduce) => {
  const media = window.matchMedia.bind(window);
  jest.spyOn(window, 'matchMedia').mockImplementation(query => ({
    ...media(query),
    matches: reduce && query.includes('prefers-reduced-motion'),
  }));
  const { unmount } = render(<LaneRunner />);
  expectReady();
  expect(context.translate).toHaveBeenCalledWith(150, 438);
  const canvas = screen.getByLabelText('Lane Runner game canvas');
  expect(canvas.closest('[data-game-viewport]')).toHaveAttribute('data-reduced-motion', String(reduce));
  context.translate.mockClear();
  advance(30000);
  expectReady();
  expect(context.translate).not.toHaveBeenCalled();
  await act(async () => { canvas.width = 450; });
  expect(context.translate).toHaveBeenCalledWith(150, 438);
  fireEvent.click(button('Help'));
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.click(button('Close'));
  fireEvent.click(button('Pause'));
  fireEvent.click(button('Resume'));
  advance(10000);
  expectReady();
  fireEvent.click(button('Play'));
  advance(450);
  expect(screen.getByText(/^Score: [1-9]/)).toBeVisible();
  fireEvent.click(button('Restart'));
  advance(30000);
  expectReady();
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test.each([['ArrowLeft', 50], ['ArrowRight', 250], ['Enter', 150]])(
  'the first %s starts in the requested lane without an extra keypress',
  (key, x) => {
    const { rerender } = render(<LaneRunner windowMeta={{ isFocused: false }} />);
    fireEvent.keyDown(window, { key });
    rerender(<LaneRunner windowMeta={{ isFocused: true }} />);
    fireEvent.keyDown(window, { key, repeat: true });
    fireEvent.keyDown(window, { key, ctrlKey: true });
    expectReady();
    fireEvent.keyDown(window, { key });
    advance(300);
    expect(context.translate).toHaveBeenLastCalledWith(x, 438);
    expect(screen.getByText(/^Score: [1-9]/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  },
);

test('a pad press starts directly in the chosen lane', () => {
  localStorage.setItem('lane-runner:control', JSON.stringify('touch'));
  render(<LaneRunner />);
  fireEvent.click(button('Move left'));
  advance(300);
  expect(context.translate).toHaveBeenLastCalledWith(50, 438);
  expect(screen.getByText(/^Score: [1-9]/)).toBeVisible();
});

test('only deliberate taps and horizontal swipes start the race', () => {
  render(<LaneRunner />);
  const canvas = screen.getByLabelText('Lane Runner game canvas');
  jest.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ width: 300, left: 0 });
  const point = (type, x, y) => {
    const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, cancelable: true });
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
    fireEvent(canvas, event);
  };
  point('pointerdown', 150, 100);
  point('pointercancel', 150, 100);
  point('pointerup', 150, 100);
  point('pointerdown', 150, 100);
  point('pointerup', 151, 210);
  advance(6000);
  expectReady();
  for (const [start, end, expected] of [[150, 150, 150], [260, 261, 250], [160, 110, 50]]) {
    point('pointerdown', start, 80);
    point('pointerup', end, 80);
    advance(300);
    expect(context.translate).toHaveBeenLastCalledWith(expected, 438);
    expect(screen.getByText(/^Score: [1-9]/)).toBeVisible();
    fireEvent.click(button('Restart'));
  }
});

test('the glider banks for a fixed interval on either side and respects reduced motion', () => {
  for (const rate of [60, 120, 144, 240]) {
    const times = [0, 0.15, 0.26].map(t => Math.round(t * rate) / rate);
    expect(times.map(t => bankFrame(-1, t, false))).toEqual([0, 1, 2]);
    expect(times.map(t => bankFrame(1, t, false))).toEqual([4, 3, 2]);
    expect(times.map(t => bankFrame(1, t, true))).toEqual([2, 2, 2]);
  }
});

test('tilt sensitivity preview updates both lanes without starting a run', () => {
  render(<LaneRunner />);
  fireEvent.click(button('Settings'));
  fireEvent.click(screen.getByText('Tilt preview'));
  expect(screen.getByText(/● Center/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Tilt sensitivity'), { target: { value: '2' } });
  expect(screen.getByText(/● Right/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Simulated tilt'), { target: { value: '-10' } });
  expect(screen.getByText(/● Left/)).toBeVisible();
  fireEvent.click(button('Close settings'));
  expect(screen.getByText('Score: 0')).toBeVisible();
});
