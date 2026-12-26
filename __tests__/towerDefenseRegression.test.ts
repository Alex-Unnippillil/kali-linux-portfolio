import { createTowerDefenseEngine, validateRouteCells } from '../apps/games/tower-defense/engine';

const pathCells = Array.from({ length: 10 }, (_, x) => ({ x, y: 1 }));
const make = () => createTowerDefenseEngine({ pathCells, spawnInterval: 0.1, waveConfig: [['fast', 'tank']] });
const cell = { x: 1, y: 0 };

test('rejects off-board, fractional, duplicate and route placements without spending', () => {
  const engine = make();
  expect(engine.dispatch({ type: 'place-tower', cell }).ok).toBe(true);
  for (const invalid of [cell, { x: -1, y: 2 }, { x: 2, y: 1 }, { x: 1.3, y: 2 }]) {
    expect(engine.dispatch({ type: 'place-tower', cell: invalid }).ok).toBe(false);
  }
  expect(engine.getState().gold).toBe(20);
  expect(validateRouteCells([cell, { x: 2, y: 0 }, cell], 10)).toBeTruthy();
});

test('reset returns the purchased pre-wave plan without duplicating gold or upgrades', () => {
  const engine = make();
  engine.dispatch({ type: 'place-tower', cell });
  engine.dispatch({ type: 'upgrade-tower', index: 0, upgrade: 'range' });
  engine.startRun(true);
  engine.dispatch({ type: 'sell-tower', index: 0 });
  expect(engine.getState().gold).toBe(22);
  engine.resetRun();
  expect(engine.getState().gold).toBe(10);
  expect(engine.getState().towers[0]).toMatchObject({ level: 2, range: 2.5 });
  expect(engine.getState().enemies).toHaveLength(0);
  engine.startRun(true);
  engine.resetRun();
  expect(engine.getState().gold).toBe(10);
});

test('running waves reject route changes and malformed imports', () => {
  const engine = make();
  for (const waves of [[], [1], [['unknown']], [null], [['constructor']]]) {
    expect(engine.dispatch({ type: 'set-wave-config', waves: waves as never }).ok).toBe(false);
  }
  expect(engine.getState().waveConfig).toEqual([['fast', 'tank']]);
  engine.startRun(true);
  expect(engine.dispatch({ type: 'undo-path-cell' }).ok).toBe(false);
  expect(engine.dispatch({ type: 'clear-path-cells' }).ok).toBe(false);
  expect(engine.startRun().ok).toBe(false);
  expect(engine.getState().route).toHaveLength(10);
});

test.each([60, 120, 144, 240])('moving enemies conserve distance at %i Hz', (hz) => {
  const engine = make();
  engine.startRun(true);
  for (let i = 0; i < hz * 2; ++i) engine.tick(1 / hz);
  const [fast, tank] = engine.getState().enemies;
  expect(fast.x).toBeCloseTo((2 - 0.1) * 1.5, 1);
  expect(tank.x).toBeCloseTo((2 - 0.2) * 0.75, 1);
  expect(engine.getState().stats.elapsedMs).toBeCloseTo(2000);
});

test('a lethal hit redirects the next tower instead of wasting its shot', () => {
  const engine = make();
  engine.startRun(true);
  engine.tick(0.1);
  engine.tick(0.1);
  engine.getState().enemies[0].health = 1;
  engine.dispatch({ type: 'place-tower', cell });
  engine.dispatch({ type: 'place-tower', cell: { x: 0, y: 0 } });
  engine.tick(0.018);
  expect(engine.getState().enemies).toHaveLength(1);
  expect(engine.getState().enemies[0].health).toBe(13);
  expect(engine.getState().stats.enemiesDefeated).toBe(1);
  expect(engine.getState().gold).toBe(13);
});

test('wave import identifies negative counts by wave and keeps the playable plan', () => {
  const engine = make();
  const result = engine.dispatch({ type: 'set-wave-config', waves: [['fast'], [{ count: -2 }]] as never });
  expect(result).toMatchObject({ ok: false, toast: expect.stringContaining('Wave 2') });
  expect(engine.getState().waveConfig).toEqual([['fast', 'tank']]);
  expect(engine.startRun(true).ok).toBe(true);
});
