import { createGame, tick, resize, SAFE_SPAWN_RADIUS } from '../components/apps/asteroids-engine';

const snapshotState = (state: any) => ({
  ship: {
    x: state.ship.x,
    y: state.ship.y,
    angle: state.ship.angle,
    velX: state.ship.velX,
    velY: state.ship.velY,
    lives: state.lives,
  },
  level: state.level,
  score: state.score,
  asteroids: state.asteroids.map((a: any) => ({
    x: a.x,
    y: a.y,
    r: a.r,
    dx: a.dx,
    dy: a.dy,
  })),
});

describe('asteroids engine', () => {
  it('is deterministic for identical seeds and inputs', () => {
    const gameA = createGame({ worldW: 800, worldH: 600, seed: 'test', startLevel: 1 });
    const gameB = createGame({ worldW: 800, worldH: 600, seed: 'test', startLevel: 1 });
    const input = { turn: 0.2, thrust: 0.6, fire: false, hyperspace: false, useInventory: null };
    for (let i = 0; i < 10; i += 1) {
      tick(gameA, input, 16);
      tick(gameB, input, 16);
    }
    expect(snapshotState(gameA)).toEqual(snapshotState(gameB));
  });

  it('ends the run when lives reach zero', () => {
    const game = createGame({ worldW: 600, worldH: 400, seed: 'test', startLevel: 1 });
    game.lives = 1;
    game.asteroids = [
      {
        x: game.ship.x,
        y: game.ship.y,
        px: game.ship.x,
        py: game.ship.y,
        dx: 0,
        dy: 0,
        r: 25,
      },
    ];
    // First tick triggers collision and starts gameOverTimer
    tick(game, { turn: 0, thrust: 0, fire: false, hyperspace: false, useInventory: null }, 16);

    // Run additional ticks to countdown gameOverTimer (starts at 120) 
    for (let i = 0; i < 200; i++) {
      tick(game, { turn: 0, thrust: 0, fire: false, hyperspace: false, useInventory: null }, 16);
    }

    // Check if gameOver flag is set or gameOver event was fired
    const gameOver = game.events.find((evt: any) => evt.type === 'gameOver') || game.gameOver;
    expect(gameOver).toBeDefined();
    expect(game.lives).toBe(0);
    expect(game.gameOver).toBe(true);
  });

  it('keeps separate windows deterministic when players use hyperspace', () => {
    const create = () => createGame({ worldW: 800, worldH: 600, seed: 'isolation' });
    const game = create();
    const other = create();
    const jump = { turn: 0, thrust: 0, fire: false, hyperspace: true, useInventory: null };
    tick(game, jump, 16);
    tick(other, jump, 16);
    expect(snapshotState(game)).toEqual(snapshotState(other));
    expect(game.ship.px).toBe(game.ship.x);
    expect(game.ship.py).toBe(game.ship.y);
  });

  it('keeps the ship visible while resizing and ignores hidden canvases', () => {
    const game = createGame({ worldW: 1000, worldH: 800, seed: 'resize' });
    resize(game, 0, 0);
    expect(game.worldW).toBe(1000);
    resize(game, 300, 200);
    expect(game.ship.x).toBe(150);
    expect(game.ship.y).toBe(100);
    expect(game.ship.px).toBe(150);
    expect(game.ship.py).toBe(100);
    expect(game.asteroids.every((rock: { x: number; y: number }) =>
      rock.x >= 0 && rock.x < 300 && rock.y >= 0 && rock.y < 200)).toBe(true);
  });

  it('spawns asteroids outside the safe radius of the ship', () => {
    const game = createGame({ worldW: 1000, worldH: 800, seed: 'spawn-test', startLevel: 1 });
    const { ship } = game;
    const tooClose = game.asteroids.some(
      (a: any) => Math.hypot(a.x - ship.x, a.y - ship.y) < SAFE_SPAWN_RADIUS + a.r,
    );
    expect(tooClose).toBe(false);
  });

  it('builds asteroid shapes for classic outlines', () => {
    const game = createGame({ worldW: 800, worldH: 600, seed: 'shape-test', startLevel: 1 });
    const asteroid = game.asteroids[0];
    expect(Array.isArray(asteroid.shape)).toBe(true);
    expect(asteroid.shape.length).toBeGreaterThan(6);
  });
});
