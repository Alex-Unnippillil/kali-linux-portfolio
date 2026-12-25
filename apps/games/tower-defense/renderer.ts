import { ENEMY_TYPES, TargetingMode } from '.';
import type {
  TowerDefenseState,
  Vec,
  ShotLine,
  HitRing,
  DamageNumber,
} from './engine';

export type TowerDefenseRenderView = {
  hoveredIndex: number | null;
  selectedIndex: number | null;
  cursor: Vec;
  showCursor: boolean;
};


const TARGETING_SYMBOLS: Record<TargetingMode, string> = {
  first: 'F',
  last: 'L',
  strong: 'S',
  weak: 'W',
  closest: 'C',
};

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
};

const shape = (ctx: CanvasRenderingContext2D, color: string, ...points: number[]) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.fill();
};

// Terrain is drawn once per route. Seeded details stay in place while editing.
const drawGrid = (ctx: CanvasRenderingContext2D, gridSize: number, cell: number) => {
  const size = gridSize * cell;
  const grass = ctx.createLinearGradient(0, 0, size, size);
  grass.addColorStop(0, '#598563');
  grass.addColorStop(0.46, '#83a765');
  grass.addColorStop(1, '#40725e');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, size, size);
  let seed = 17;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const left = x * cell;
      const top = y * cell;
      ctx.fillStyle = (x + y) % 2 ? '#163b2510' : '#efffa50d';
      ctx.fillRect(left, top, cell, cell);
      for (let j = 0; j < 7; j++) {
        const px = left + random() * cell;
        const py = top + random() * cell;
        if (j < 2) shape(ctx, '#274f314d', px - 3, py - 4, px, py, px + 2, py - 5, px + 1, py + 1);
        else disc(ctx, px, py, random() * 1.7, j === 2 ? '#edf59566' : '#1c693c3a');
      }
      const edge = !x || !y || x === gridSize - 1 || y === gridSize - 1;
      if (random() < (edge ? 0.78 : 0.11)) {
        ctx.save();
        ctx.translate(left + cell * (x < gridSize / 2 ? 0.2 : 0.8), top + cell * 0.76);
        const s = (cell / 40) * (edge ? 0.97 : 0.65);
        ctx.scale(s, s);
        disc(ctx, 2, -2, 9, '#19382842');
        ctx.fillStyle = '#573f25';
        ctx.fillRect(-2, -8, 4, 10);
        shape(ctx, '#1c5246', -10, -4, 0, -22, 10, -4, 0, -1);
        shape(ctx, '#2e8363', -8, -11, 0, -28, 8, -11, 0, -8);
        shape(ctx, '#77bc73', -8, -11, 0, -28, -2, -14);
        ctx.restore();
      }
    }
  }
  ctx.strokeStyle = '#18322649';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= gridSize; i += 1) {
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
  }
  ctx.stroke();
};

const drawRouteLayer = (ctx: CanvasRenderingContext2D, cells: Vec[], route: Vec[], cell: number) => {
  if (!cells.length) return;
  ctx.save();
  ctx.scale(cell, cell);
  ctx.translate(0.5, 0.5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  cells.forEach(({ x, y }, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  const lane = (width: number, color: string) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  lane(1.02, '#3d532eaa');
  lane(0.89, '#a06e46');
  lane(0.77, route.length ? '#eac17f' : '#e5966d');
  cells.forEach(({ x, y }, i) => {
    disc(ctx, x + 0.26, y + 0.22, 0.044, '#85532c66');
    disc(ctx, x - 0.21, y - 0.17, 0.061, '#fff4b969');
    if (i % 3 === 2 && cells[i + 1]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(cells[i + 1].y - y, cells[i + 1].x - x));
      shape(ctx, '#9656238a', -0.11, -0.19, 0.16, 0, -0.11, 0.19, -0.02, 0);
      ctx.restore();
    }
  });
  const [start, next] = cells;
  ctx.save();
  ctx.translate(start.x, start.y);
  if (next) ctx.rotate(Math.atan2(next.y - start.y, next.x - start.x));
  disc(ctx, 0, 0, 0.4, '#6d331d');
  disc(ctx, 0, 0, 0.33, '#e35b39');
  shape(ctx, '#fff9d5', -0.14, -0.19, 0.19, 0, -0.14, 0.19);
  ctx.restore();
  if (next) {
    const goal = cells[cells.length - 1];
    ctx.translate(goal.x, goal.y);
    shape(ctx, '#213952', -0.44, -0.32, 0, -0.45, 0.44, -0.32, 0.34, 0.22, 0, 0.5, -0.34, 0.22);
    shape(ctx, '#8de7ef', -0.36, -0.26, 0, -0.38, 0.36, -0.26, 0.27, 0.16, 0, 0.4, -0.27, 0.16);
    shape(ctx, '#247bc3', 0, -0.38, 0.36, -0.26, 0.27, 0.16, 0, 0.4);
  }
  ctx.restore();
};

const drawTowers = (
  ctx: CanvasRenderingContext2D,
  state: TowerDefenseState,
  view: TowerDefenseRenderView,
) => {
  const size = state.cellSize;
  for (const i of new Set([view.selectedIndex, view.hoveredIndex])) {
    if (i === null || !state.towers[i]) continue;
    const tower = state.towers[i];
    disc(ctx, (tower.x + 0.5) * size, (tower.y + 0.5) * size, tower.range * size, '#75effa30');
    ctx.strokeStyle = '#c8fbff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  state.towers.forEach((tower) => {
    const shot = state.shotLines.find((line) => line.x1 === tower.x && line.y1 === tower.y);
    ctx.save();
    ctx.translate((tower.x + 0.5) * size, (tower.y + 0.5) * size);
    ctx.scale(size / 40, size / 40);
    disc(ctx, 1, 3, 17, '#18352c80');
    disc(ctx, 0, 2, 16, '#172b42');
    disc(ctx, 0, -1, 16, '#abc5d4');
    disc(ctx, 0, -1, 13, '#476b83');
    for (let j = 0; j < Math.min(tower.level, 5); j++) {
      disc(ctx, (j - (Math.min(tower.level, 5) - 1) / 2) * 4, 12, 1.6, '#ffe283');
    }
    ctx.save();
    ctx.rotate(shot ? Math.atan2(shot.y2 - tower.y, shot.x2 - tower.x) : -Math.PI / 4);
    ctx.fillStyle = '#143149';
    ctx.fillRect(1, -5, 20, 9);
    ctx.fillStyle = '#87bcd0';
    ctx.fillRect(5, -4, 15, 4);
    ctx.fillStyle = shot ? '#fff5b1' : '#213948';
    ctx.fillRect(16, -6, 5, 11);
    ctx.restore();
    disc(ctx, 0, -2, 11, '#163347');
    disc(ctx, 0, -3, 9, '#41ddf4');
    ctx.fillStyle = '#062839';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TARGETING_SYMBOLS[tower.targeting], 0, -2);
    ctx.restore();
  });
};

const drawEnemies = (ctx: CanvasRenderingContext2D, state: TowerDefenseState) => {
  state.enemies.forEach((enemy) => {
    const tank = enemy.type === 'tank';
    const next = state.route[enemy.pathIndex + 1];
    ctx.save();
    ctx.translate((enemy.x + 0.5) * state.cellSize, (enemy.y + 0.5) * state.cellSize);
    ctx.scale(state.cellSize / 40, state.cellSize / 40);
    disc(ctx, 1, 3, tank ? 14 : 10, '#593b2977');
    ctx.save();
    if (next) ctx.rotate(Math.atan2(next.y - enemy.y, next.x - enemy.x));
    if (tank) {
      ctx.fillStyle = '#492b38';
      ctx.fillRect(-13, -12, 26, 24);
      ctx.fillStyle = '#f58a34';
      ctx.fillRect(-10, -9, 20, 18);
      ctx.fillStyle = '#ffdc70';
      ctx.fillRect(-10, -9, 20, 3);
      disc(ctx, 1, 0, 6, '#793425');
      disc(ctx, 2, -1, 4, '#ffbb3a');
    } else {
      shape(ctx, '#76213a', -11, -11, 13, 0, -11, 11, -7, 0);
      shape(ctx, '#f4454e', -8, -8, 10, 0, -8, 8, -3, 0);
      shape(ctx, '#fff9c7', -2, -3, 5, 0, -2, 3);
    }
    ctx.restore();
    const max = ENEMY_TYPES[enemy.type as keyof typeof ENEMY_TYPES]?.health ?? enemy.health;
    const fraction = Math.max(0, Math.min(1, enemy.health / Math.max(1, max)));
    ctx.fillStyle = '#1e2831';
    ctx.fillRect(-13, -19, 26, 5);
    ctx.fillStyle = fraction > 0.35 ? '#7fffaa' : '#ff896f';
    ctx.fillRect(-12, -18, 24 * fraction, 3);
    ctx.restore();
  });
};

const drawShots = (
  ctx: CanvasRenderingContext2D,
  shotLines: ShotLine[],
  cellSize: number,
) => {
  shotLines.forEach((shot) => {
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(218,255,255,${shot.life * 4})`;
    ctx.beginPath();
    ctx.moveTo(shot.x1 * cellSize + cellSize / 2, shot.y1 * cellSize + cellSize / 2);
    ctx.lineTo(shot.x2 * cellSize + cellSize / 2, shot.y2 * cellSize + cellSize / 2);
    ctx.stroke();
  });
};

const drawHitRings = (
  ctx: CanvasRenderingContext2D,
  hitRings: HitRing[],
  cellSize: number,
) => {
  hitRings.forEach((ring) => {
    ctx.strokeStyle = `rgba(255,0,0,${ring.life})`;
    ctx.beginPath();
    ctx.arc(
      ring.x * cellSize + cellSize / 2,
      ring.y * cellSize + cellSize / 2,
      (cellSize / 2) * (1 - ring.life * 0.5),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  });
};

const drawDamageNumbers = (
  ctx: CanvasRenderingContext2D,
  damageNumbers: DamageNumber[],
  cellSize: number,
) => {
  damageNumbers.forEach((d) => {
    ctx.fillStyle = `rgba(40,18,32,${d.life})`;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      d.value.toString(),
      d.x * cellSize + cellSize / 2,
      d.y * cellSize + cellSize / 2 - (1 - d.life) * 10,
    );
  });
};

export const createTowerDefenseRenderer = () => {
  let staticCanvas: HTMLCanvasElement | null = null;
  let staticCtx: CanvasRenderingContext2D | null = null;
  let lastKey = '';
  let lastDpr = 1;
  let lastSize = 0;

  const buildStaticLayer = (state: TowerDefenseState, dpr: number) => {
    const size = state.gridSize * state.cellSize;
    const desiredSize = Math.round(size * dpr);
    if (!staticCanvas) {
      staticCanvas = document.createElement('canvas');
    }
    if (staticCanvas.width !== desiredSize || staticCanvas.height !== desiredSize) {
      staticCanvas.width = desiredSize;
      staticCanvas.height = desiredSize;
    }
    staticCtx = staticCanvas.getContext('2d');
    if (!staticCtx) return;
    staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    staticCtx.clearRect(0, 0, size, size);
    drawGrid(staticCtx, state.gridSize, state.cellSize);
    drawRouteLayer(staticCtx, state.pathCells, state.route, state.cellSize);
  };

  const render = (
    ctx: CanvasRenderingContext2D,
    state: TowerDefenseState,
    view: TowerDefenseRenderView,
  ) => {
    const size = state.gridSize * state.cellSize;
    // A fractional DPR must not reset the whole canvas on every frame.
    const desiredSize = Math.round(size * (window.devicePixelRatio || 1));
    const dpr = desiredSize / size;

    if (ctx.canvas.width !== desiredSize || ctx.canvas.height !== desiredSize) {
      ctx.canvas.width = desiredSize;
      ctx.canvas.height = desiredSize;
    }

    const pathKey = state.pathCells.map((cell) => `${cell.x},${cell.y}`).join('|');
    if (pathKey !== lastKey || dpr !== lastDpr || size !== lastSize) {
      lastKey = pathKey;
      lastDpr = dpr;
      lastSize = size;
      buildStaticLayer(state, dpr);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (staticCanvas) {
      ctx.drawImage(staticCanvas, 0, 0);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTowers(ctx, state, view);
    drawEnemies(ctx, state);
    drawShots(ctx, state.shotLines, state.cellSize);
    drawHitRings(ctx, state.hitRings, state.cellSize);
    drawDamageNumbers(ctx, state.damageNumbers, state.cellSize);

    if (view.showCursor) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(
        view.cursor.x * state.cellSize + 2,
        view.cursor.y * state.cellSize + 2,
        state.cellSize - 4,
        state.cellSize - 4,
      );
      ctx.setLineDash([]);
    }
  };

  return { render };
};
