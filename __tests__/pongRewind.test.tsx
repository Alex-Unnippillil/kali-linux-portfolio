import { act, fireEvent, render, screen } from '@testing-library/react';
import Pong from '../components/apps/pong';

let mockTick: (delta: number) => void;
jest.mock('../components/apps/Games/common/useGameLoop', () => ({
  __esModule: true,
  default: (step: typeof mockTick) => { mockTick = step; },
}));

test('practice rewinds the score, ball and paddle together across a point', () => {
  const context = document.createElement('canvas').getContext('2d')!;
  const get = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const arcs = jest.spyOn(context, 'arc');
  const rects = jest.spyOn(context, 'fillRect');
  try {
    render(<Pong windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    const score = screen.getByText(/^Player: 0 \| Opponent: 0/);
    const rewind = screen.getByRole('button', { name: 'Rewind 2 seconds' });
    const snapshots: string[] = [];
    const read = () => JSON.stringify({
      points: score.textContent?.split(' · ')[0],
      ball: arcs.mock.calls.at(-1)?.slice(0, 2),
      paddle: rects.mock.calls.at(-7)?.slice(0, 2),
    });
    for (let frame = 0; frame < 900; frame++) {
      if (frame % 120 === 0) fireEvent.keyDown(window, { key: 'ArrowDown', code: 'ArrowDown' });
      if (frame % 120 === 45) fireEvent.keyUp(window, { key: 'ArrowDown', code: 'ArrowDown' });
      const before = score.textContent?.split(' · ')[0];
      act(() => mockTick(1 / 60));
      snapshots.push(read());
      if (frame >= 120 && before !== score.textContent?.split(' · ')[0]) {
        expect(rewind).toBeEnabled();
        fireEvent.click(rewind);
        expect(read()).toBe(snapshots[frame - 120]);
        return;
      }
    }
    throw new Error('A practice point was never scored');
  } finally {
    get.mockRestore();
  }
});
