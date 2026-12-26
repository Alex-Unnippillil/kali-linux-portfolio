import { act, fireEvent, render, screen } from '@testing-library/react';
import CarRacer from '../components/apps/car-racer';

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const button = (name: string) => screen.getByRole('button', { name });

test('starts on Enter and paints the selected car even before starting', () => {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const shapes = jest.spyOn(ctx, 'fill');
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  render(<CarRacer />);
  expect(shapes).toHaveBeenCalled();
  shapes.mockClear();
  fireEvent.click(button('Blue'));
  expect(shapes).toHaveBeenCalled();
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(button('Steer left')).toBeEnabled();
  fireEvent.click(button('Pause'));
  expect(button('Steer left')).toBeDisabled();
});

test('paints during worker startup and recovers from a later worker failure', () => {
  const surface = HTMLCanvasElement.prototype;
  const originalTransfer = Object.getOwnPropertyDescriptor(surface, 'transferControlToOffscreen');
  const originalOffscreen = Object.getOwnPropertyDescriptor(window, 'OffscreenCanvas');
  const post = jest.spyOn(Worker.prototype, 'postMessage');
  const stop = jest.spyOn(Worker.prototype, 'terminate');
  const context = document.createElement('canvas').getContext('2d')!;
  const shapes = jest.spyOn(context, 'fill');
  jest.spyOn(surface, 'getContext').mockReturnValue(context);
  Object.defineProperty(window, 'OffscreenCanvas', { configurable: true, value: class {} });
  Object.defineProperty(surface, 'transferControlToOffscreen', { configurable: true, value: () => ({}) });
  try {
    const { container, unmount } = render(<CarRacer />);
    const preview = container.querySelector('canvas');
    expect(preview).toBeVisible();
    expect(shapes).toHaveBeenCalled();
    const worker = post.mock.instances[0] as unknown as Worker;
    shapes.mockClear();
    fireEvent.click(button('Green'));
    expect(shapes).toHaveBeenCalled();
    expect(post).toHaveBeenCalledTimes(2); // Surface and first frame only
    worker.onmessage?.(new MessageEvent('message', { data: 'painted' }));
    const active = container.querySelector('canvas');
    expect(active).not.toBe(preview);
    expect(active).toBeVisible();
    expect(post).toHaveBeenCalledTimes(3); // Latest preview replaces the initial paint
    shapes.mockClear();
    worker.onerror?.(new ErrorEvent('error'));
    expect(container.querySelector('canvas')).not.toBe(active);
    expect(shapes).toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    if (originalTransfer) Object.defineProperty(surface, 'transferControlToOffscreen', originalTransfer);
    else Reflect.deleteProperty(surface, 'transferControlToOffscreen');
    if (originalOffscreen) Object.defineProperty(window, 'OffscreenCanvas', originalOffscreen);
    else Reflect.deleteProperty(window, 'OffscreenCanvas');
  }
});

test('ignores directions before starting, while paused, or in another window', () => {
  const { rerender } = render(<CarRacer />);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByText('Score: 0')).toBeInTheDocument();
  fireEvent.click(button('Start'));
  fireEvent.click(button('Pause'));
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByText('Score: 0')).toBeInTheDocument();
  fireEvent.click(button('Resume'));
  rerender(<CarRacer windowMeta={{ isFocused: false }} />);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  const editor = document.createElement('textarea');
  document.body.appendChild(editor);
  editor.focus();
  for (const key of ['a', 'd', 'w']) {
    expect(fireEvent.keyDown(editor, { key, code: 'Key' + key.toUpperCase() })).toBe(true);
  }
  act(() => jest.advanceTimersByTime(1500));
  editor.remove();
  expect(screen.getByText('Score: 0')).toBeInTheDocument();
});

test('crashing stops the clock, preserves the final score and offers a working restart', () => {
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  const { unmount } = render(<CarRacer />);
  fireEvent.click(button('Start'));
  act(() => jest.advanceTimersByTime(3200));
  expect(screen.getByRole('alert')).toHaveTextContent('Crash!');
  expect(screen.getByText('Score: ' + localStorage.getItem('car_racer_high'))).toBeVisible();
  fireEvent.click(button('Restart'));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('Score: 0')).toBeVisible();
  act(() => jest.advanceTimersByTime(1100));
  expect(screen.getByText(/^Score: 1\d\d$/)).toBeVisible();
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test('the active animation frame is cancelled after steering and unmount', () => {
  const { unmount } = render(<CarRacer />);
  fireEvent.click(button('Start'));
  act(() => jest.advanceTimersByTime(100));
  fireEvent.click(button('Steer left'));
  expect(screen.getByText(/^Score: 5\d$/)).toBeVisible();
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});
