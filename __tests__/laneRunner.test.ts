import {
  advanceLaneSpeed,
  parseLaneSettings,
  detectCollision,
  updateScore,
  canUseTilt,
  laneAfterGesture,
  CURVE_PRESETS,
} from '../components/apps/lane-runner';

describe('lane runner', () => {
  test('taps pick a lane, swipes move one lane and vertical drags are ignored', () => {
    expect(laneAfterGesture(0, 4, -5, 0.85)).toBe(2);
    expect(laneAfterGesture(0, 66, 2, 0.85)).toBe(1);
    expect(laneAfterGesture(1, -120, 3, 0.1)).toBe(0);
    expect(laneAfterGesture(0, -32, 1, -0.1)).toBe(0);
    expect(laneAfterGesture(1, -26, -41, 0.1)).toBe(1);
    expect(laneAfterGesture(1, 5, 4, -0.1)).toBe(1);
  });

  test('collision ends run', () => {
    const playerLane = 1;
    const obstacles = [{ lane: 1, y: 460 }];
    expect(detectCollision(playerLane, obstacles, 460, 20)).toBe(true);
    const nearMiss = [{ lane: 1, y: 477 }];
    expect(detectCollision(playerLane, nearMiss, 460, 20)).toBe(false);
  });

  test('score increments with distance', () => {
    expect(updateScore(0, 5, 2)).toBe(10);
  });

  test('tilt disabled when not permitted', async () => {
    const original = (global as any).DeviceOrientationEvent;
    (global as any).DeviceOrientationEvent = {
      requestPermission: jest.fn().mockResolvedValue('denied'),
    };
    const allowed = await canUseTilt();
    expect(allowed).toBe(false);
    (global as any).DeviceOrientationEvent = original;
  });

  test('curve presets map progress to expected values', () => {
    const t = 0.5;
    expect(CURVE_PRESETS.linear(t)).toBeCloseTo(0.5);
    expect(CURVE_PRESETS['ease-in'](t)).toBeCloseTo(0.25);
    expect(CURVE_PRESETS['ease-out'](t)).toBeCloseTo(Math.sqrt(0.5));
  });
});

test.each([60, 120, 144, 240])('lane speed leaves time to dodge late in a run at %i Hz', (hz) => {
  const speeds = [100, 120, 140];
  for (let i = 0; i < 180 * hz; ++i) {
    speeds.forEach((speed, lane) => {
      speeds[lane] = advanceLaneSpeed(lane, speed, 20, 1 / hz);
    });
  }
  expect(speeds).toEqual([560, 580, 600]);
  expect(Math.max(...speeds) / 60).toBeLessThan(22);
});

test('imports only known preferences and rejects partially corrupt settings atomically', () => {
  expect(parseLaneSettings('{"difficulty":"hard","sensitivity":1.2,"score":42}')).toEqual({
    difficulty: 'hard', sensitivity: 1.2,
  });
  for (const invalid of ['null', '[]', '{}', '{"control":"bad"}', '{"curve":"constructor"}',
    '{"difficulty":"hard","sensitivity":"1"}', '{"difficulty":"toString"}']) {
    expect(() => parseLaneSettings(invalid)).toThrow();
  }
});
