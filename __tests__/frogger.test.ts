import {
  clampDelta,
  initLane,
  updateCars,
  handlePads,
  PAD_POSITIONS,
  rampLane,
  carLaneDefs,
  logLaneDefs,
} from '../components/apps/frogger';

import { populateLane, updateLogs } from '../components/apps/frogger/engine';

describe('frogger mechanics', () => {
  test('lane spawn variance via lane-local RNG', () => {
    const def = { y: 4, dir: 1, speed: 1, spawnRate: 1, length: 1 };
    let lane = initLane(def, 42);
    const intervals: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      intervals.push(Number(lane.timer.toFixed(5)));
      lane = updateCars([lane], { x: 0, y: 0 }, lane.timer).lanes[0];
    }
    expect(new Set(intervals).size).toBeGreaterThan(1);
  });

  test('safe pad logic allows only unoccupied pads', () => {
    let pads = PAD_POSITIONS.map(() => false);
    const hit = handlePads({ x: PAD_POSITIONS[0], y: 0 }, pads);
    expect(hit.padHit).toBe(true);
    expect(hit.dead).toBe(false);
    pads = hit.pads;
    const repeat = handlePads({ x: PAD_POSITIONS[0], y: 0 }, pads);
    expect(repeat.dead).toBe(true);
    const miss = handlePads({ x: 2, y: 0 }, PAD_POSITIONS.map(() => false));
    expect(miss.dead).toBe(true);
  });

  test('speed ramp scales lane speeds and spawn rates', () => {
    const level = 3; // two increments
    const car = rampLane(carLaneDefs[0], level, 0.3, 1);
    expect(car.speed).toBeCloseTo(carLaneDefs[0].speed * 1.4);
    expect(car.spawnRate).toBeCloseTo(
      Math.max(0.3, carLaneDefs[0].spawnRate * 0.8)
    );
    const log = rampLane(logLaneDefs[0], level, 0.5, 1);
    expect(log.speed).toBeCloseTo(logLaneDefs[0].speed * 1.4);
    expect(log.spawnRate).toBeCloseTo(
      Math.max(0.5, logLaneDefs[0].spawnRate * 0.8)
    );
  });

  test('difficulty multiplier adjusts lane speed', () => {
    const hard = rampLane(carLaneDefs[0], 1, 0.3, 1.2);
    expect(hard.speed).toBeCloseTo(carLaneDefs[0].speed * 1.2);
    const easy = rampLane(carLaneDefs[0], 1, 0.3, 0.8);
    expect(easy.speed).toBeCloseTo(carLaneDefs[0].speed * 0.8);
  });

  test('clamps large dt values to avoid simulation spikes', () => {
    expect(clampDelta(1.5)).toBeCloseTo(0.25);
    expect(clampDelta(-1)).toBeCloseTo(0);
    expect(clampDelta(0.1)).toBeCloseTo(0.1);
  });
});

test.each([60, 120, 144, 240])('a riding frog travels with its log at %i Hz', (hz) => {
  const lane = initLane({ y: 1, dir: 1, speed: 0.75, spawnRate: 10, length: 2 }, 42);
  lane.entities.push({ x: 2 });
  let lanes = [lane];
  let frog = { x: 2, y: 1 };
  for (let i = 0; i < hz * 2; i++) {
    const result = updateLogs(lanes, frog, 1 / hz);
    expect(result.dead).toBe(false);
    lanes = result.lanes;
    frog = result.frog;
  }
  expect(frog.x).toBeCloseTo(3.5);
  expect(lanes[0].entities[0].x).toBeCloseTo(frog.x);
});

test('only water lanes require support at the frog center', () => {
  const lane = initLane({ y: 2, dir: -1, speed: 1, spawnRate: 10, length: 2 }, 42);
  lane.entities.push({ x: 1 });
  expect(updateLogs([lane], { x: 2.6, y: 2 }, 0.1).dead).toBe(true);
  expect(updateLogs([], { x: 2, y: 3 }, 0.1).dead).toBe(false);
});

test('roads and logs are already visible at the first hop and do not stack', () => {
  for (const water of [true, false]) {
    for (const def of water ? logLaneDefs : carLaneDefs) {
      let lane = populateLane(initLane(def, 31), water);
      expect(lane.entities.length).toBeGreaterThan(0);
      for (let step = 0; step < 100; step++) {
        lane = (water ? updateLogs : updateCars)([lane], { x: 3, y: 7 }, 0.2).lanes[0];
        const sorted = lane.entities.map(e => e.x).sort((a, b) => a - b);
        for (let i = 1; i < sorted.length; i++) {
          expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(lane.length + (water ? 0.35 : 1.35));
        }
      }
    }
  }
});
