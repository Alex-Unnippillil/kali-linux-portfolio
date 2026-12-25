import { act, renderHook } from '@testing-library/react';
import useGameLoop from '../components/apps/Games/common/useGameLoop';

afterEach(() => jest.restoreAllMocks());

test.each([60, 120, 144, 240])('60 Hz simulation at %i Hz keeps the same pace and skips suspended time', (hz) => {
  let frame: FrameRequestCallback;
  jest.spyOn(performance, 'now').mockReturnValue(0);
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frame = callback;
    return 42;
  });
  const cancel = jest.spyOn(window, 'cancelAnimationFrame');
  const step = jest.fn();
  const { unmount } = renderHook(() => useGameLoop(step, true, 60));
  act(() => {
    for (let i = 1; i <= hz * 2; ++i) frame(1000 * i / hz);
  });
  expect(step).toHaveBeenCalledTimes(120);
  expect(step).toHaveBeenLastCalledWith(1 / 60);
  act(() => frame(30000));
  expect(step).toHaveBeenCalledTimes(126);
  unmount();
  expect(cancel).toHaveBeenCalledWith(42);
});
