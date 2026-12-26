import Reversi from '../components/apps/reversi';
import { Inventory } from '../components/apps/asteroids';
import { POWER_UPS } from '../components/apps/asteroids-utils';
import { fireEvent, render, screen, act, renderHook } from '@testing-library/react';
import { describeMerge } from '../components/apps/2048';
import { createFlappyEngine } from '../apps/games/flappy-bird/engine';
import { ghostDeltas, loadBestRun, recordRun } from '../games/flappy-bird/ghost';
import useLeaderboard from '../components/apps/Games/common/useLeaderboard';
import { explainNextStep } from '../workers/sudokuSolver';

test('the 2048 coach previews merges without changing the current board', () => {
  const board = [[4, 4, 0, 0], ...Array.from({ length: 3 }, () => [0, 0, 0, 0])];
  expect(describeMerge(board, 'ArrowRight')).toBe('4 + 4 → 8 · +8 points');
  expect(describeMerge(board, 'ArrowDown')).toBe('Slide only · +0 points');
  expect(board[0]).toEqual([4, 4, 0, 0]);
});

test('score comparisons use each pipe crossing and leave the ghost record intact', () => {
  const ghost = { pos: [1, 2], score: 3, crossings: [60, 120, 180] };
  recordRun('test', ghost);
  expect(ghostDeltas([60, 120, 180], loadBestRun('test'))).toEqual([0, 0, 0]);
  expect(ghostDeltas([55, 185], loadBestRun('test'))).toEqual([1, -1]);
  expect(loadBestRun('test')).toEqual(ghost);
  expect(ghostDeltas([60], { pos: [], score: 0 })).toEqual([]);
});

test('reopening Space Invaders restores tab-local scores if permanent storage is full', () => {
  const original = Storage.prototype.setItem;
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (this === localStorage) throw new Error('Quota exceeded');
    original.call(this, key, value);
  });
  try {
    const first = renderHook(() => useLeaderboard('space-invaders', 5));
    act(() => first.result.current.addScore('AAA', 200));
    expect(first.result.current.storageNotice).toContain('this tab only');
    first.unmount();
    const next = renderHook(() => useLeaderboard('space-invaders', 5));
    expect(next.result.current.scores).toEqual([expect.objectContaining({ name: 'AAA', score: 200 })]);
    expect(next.result.current.storageNotice).toContain('this tab only');
  } finally {
    write.mockRestore();
    sessionStorage.clear();
  }
});

test('the single-candidate explanation names its actual row, column and box before changes', () => {
  const board = ['534678912', '672195348', '198342567', '859761423', '426853791',
    '713924856', '961537284', '287419635', '345286170'].map(row => row.split('').map(Number));
  const step = explainNextStep(board);
  expect(step).toMatchObject({ r: 8, c: 8, value: 9 });
  expect(step?.reason).toMatch(/Row 9 has.*Column 9 has.*box has.*only 9/);
  expect(board[8][8]).toBe(0);
});

test('inventory focus describes the item and activation consumes just that slot', () => {
  const use = jest.fn();
  render(<Inventory items={[POWER_UPS.SHIELD, POWER_UPS.RAPID_FIRE]} onUse={use} />);
  const slot = screen.getByRole('button', { name: /Use Rapid/ });
  slot.focus();
  expect(slot).toHaveAccessibleDescription('Fire faster');
  expect(use).not.toHaveBeenCalled();
  fireEvent.click(slot);
  expect(use).toHaveBeenCalledWith(1);
  expect(use).toHaveBeenCalledTimes(1);
});

test('a seeded flight and its replay reach both ghost checkpoints on the same frames', () => {
  const engine = createFlappyEngine({ settings: { gravityVariant: 1, practiceMode: false, reducedMotion: true } });
  function fly(replay?: number[]) {
    engine.start(2);
    if (replay) engine.setReplay(replay);
    for (let frame = 0; frame < 650; frame++) {
      if (!replay && frame < 450 && frame % 27 === 0) engine.flap();
      const run = engine.step()?.gameOver;
      if (run) return run;
    }
    throw new Error('The recorded flight never ended');
  }
  const recorded = fly();
  expect(recorded.score).toBe(2);
  const ghost = { pos: recorded.positions, score: recorded.score, crossings: recorded.crossings };
  recordRun('seeded', ghost);
  const replay = fly(recorded.flaps);
  expect(ghostDeltas(replay.crossings, loadBestRun('seeded'))).toEqual([0, 0]);
  expect(loadBestRun('seeded')).toEqual(ghost);
});

jest.mock('../components/apps/reversiLogic', () => ({
  ...jest.requireActual('../components/apps/reversiLogic'),
  // D3 brackets the last two white discs to the east and south.
  createBoard: () => [
    '........', '........', '....WB..', '...W....',
    '...B....', '........', '........', '........',
  ].map((row) => Array.from(row, (cell) => cell === '.' ? null : cell)),
}));

test('Reversi previews and applies both directions of a keyboard capture', () => {
  render(<Reversi />);
  const board = screen.getByRole('application');
  act(() => board.focus());
  fireEvent.keyDown(board, { key: 'ArrowUp' });
  expect(screen.getByRole('status')).toHaveTextContent('D3 flips 2 discs');
  expect(screen.getByText('You 2')).toBeVisible();
  expect(screen.getByText('AI 2')).toBeVisible();
  fireEvent.keyDown(board, { key: 'Enter' });
  expect(screen.getByText('1. You → D3')).toBeVisible();
  expect(screen.getByText('You 5')).toBeVisible();
  expect(screen.getByText('AI 0')).toBeVisible();
});
