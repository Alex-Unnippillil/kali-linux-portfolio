import {
  BREAKOUT_COLS,
  BREAKOUT_ROWS,
  normalizeLayout,
} from '../components/apps/breakoutPresets';
import {
  BALL_RADIUS,
  createBricks,
  pointsForBrick,
  shouldServeFromPointer,
  stepBallPhysics,
} from '../components/apps/breakout';

describe('breakout layout normalization', () => {
  test('pads and filters invalid cells', () => {
    const raw = [[1, 2, 3, 4], ['x', -1, 2]] as any;
    const normalized = normalizeLayout(raw, BREAKOUT_ROWS, BREAKOUT_COLS);
    expect(normalized).toHaveLength(BREAKOUT_ROWS);
    normalized.forEach((row) => expect(row).toHaveLength(BREAKOUT_COLS));
    expect(normalized[0][0]).toBe(1);
    expect(normalized[0][1]).toBe(2);
    expect(normalized[0][2]).toBe(3);
    expect(normalized[0][3]).toBe(0);
    expect(normalized[1][0]).toBe(0);
    expect(normalized[1][1]).toBe(0);
  });
});

describe('breakout scoring', () => {
  test('assigns points by brick type', () => {
    expect(pointsForBrick(1)).toBe(25);
    expect(pointsForBrick(2)).toBe(50);
    expect(pointsForBrick(3)).toBe(75);
  });
});

describe('breakout input handling', () => {
  test('serves only on small pointer moves', () => {
    expect(shouldServeFromPointer(100, 108)).toBe(true);
    expect(shouldServeFromPointer(100, 140)).toBe(false);
  });
});

describe('breakout physics step', () => {
  test('a shallow right-wall shot returns left with its original speed', () => {
    const { ball } = stepBallPhysics({
      ball: { x: 394, y: 120, vx: 120, vy: -1, stuck: false, offset: 0, trail: [] },
      dt: 0.016,
      speed: 120,
      paddleX: 0,
      paddleWidth: 60,
      bricks: [],
    });
    expect(ball.vx).toBeLessThan(0);
    expect(ball.vy).toBeLessThan(0);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(120);
  });

  test('bounces off a brick deterministically', () => {
    const layout = Array.from({ length: BREAKOUT_ROWS }, () =>
      Array(BREAKOUT_COLS).fill(0),
    );
    layout[0][0] = 1;
    const bricks = createBricks(layout);
    const brick = bricks[0];
    // Position ball just touching bottom of brick (within BALL_RADIUS)
    const ball = {
      x: brick.x + brick.w / 2,
      y: brick.y + brick.h + BALL_RADIUS * 0.9, // Just touching bottom edge
      vx: 0,
      vy: -140, // Moving upward into brick
      stuck: false,
      offset: 0,
      trail: [],
    };

    const { ball: nextBall, hitBrickIndex } = stepBallPhysics({
      ball,
      dt: 0.016,
      speed: 140,
      paddleX: 0,
      paddleWidth: 60,
      bricks,
    });

    expect(hitBrickIndex).toBe(0);
    // After collision the ball should be moving downward (away from brick)
    expect(nextBall.vy).toBeGreaterThan(0);
  });

  test('reflects off the left wall', () => {
    const bricks: any[] = [];
    const ball = {
      x: BALL_RADIUS - 1,
      y: 120,
      vx: -120,
      vy: 0,
      stuck: false,
      offset: 0,
      trail: [],
    };

    const { ball: nextBall } = stepBallPhysics({
      ball,
      dt: 0.016,
      speed: 120,
      paddleX: 0,
      paddleWidth: 60,
      bricks,
    });

    expect(nextBall.vx).toBeGreaterThan(0);
  });
});
