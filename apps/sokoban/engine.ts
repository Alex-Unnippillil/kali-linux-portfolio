export type Position = { x: number; y: number };
export interface State {
  width: number;
  height: number;
  walls: Set<string>;
  targets: Set<string>;
  boxes: Set<string>;
  player: Position;
  pushes: number;
  moves: number;
  history: HistoryEntry[];
  future: HistoryEntry[];
  deadlocks: Set<string>;
}
interface HistoryEntry {
  player: Position;
  boxes: string[];
  pushes: number;
  moves: number;
}
const key = (p: Position) => `${p.x},${p.y}`;

export function loadLevel(lines: string[]): State {
  const walls = new Set<string>();
  const targets = new Set<string>();
  const boxes = new Set<string>();
  let player: Position = { x: 0, y: 0 };
  lines.forEach((line, y) => {
    line.split('').forEach((ch, x) => {
      const k = key({ x, y });
      switch (ch) {
        case '#':
          walls.add(k);
          break;
        case '.':
          targets.add(k);
          break;
        case '$':
          boxes.add(k);
          break;
        case '*':
          boxes.add(k);
          targets.add(k);
          break;
        case '@':
          player = { x, y };
          break;
        case '+':
          player = { x, y };
          targets.add(k);
          break;
        default:
          break;
      }
    });
  });
  const width = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const height = lines.length;
  const state: State = {
    width,
    height,
    walls,
    targets,
    boxes,
    player,
    pushes: 0,
    moves: 0,
    history: [],
    future: [],
    deadlocks: new Set(),
  };
  state.deadlocks = computeDeadlocks(state);
  return state;
}

function cloneState(state: State): HistoryEntry {
  return {
    player: { ...state.player },
    boxes: Array.from(state.boxes),
    pushes: state.pushes,
    moves: state.moves,
  };
}

const DIRS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
} as const;

export type DirectionKey = keyof typeof DIRS;

export const directionKeys = Object.keys(DIRS) as DirectionKey[];

function isWall(state: State, pos: Position): boolean {
  return pos.x < 0 || pos.y < 0 || pos.x >= state.width || pos.y >= state.height || state.walls.has(key(pos));
}

function isWallOrBox(state: State, pos: Position): boolean {
  return isWall(state, pos) || state.boxes.has(key(pos));
}

// Walk pushes backwards from each dock, ignoring other crates. To push from
// B to A, the worker must also fit on the cell behind B. A cell that cannot
// reach any dock even in this empty warehouse is a permanent dead square.
const reachableDocks = new WeakMap<Set<string>, Set<string>>();
function canReachDock(state: State, position: Position): boolean {
  let live = reachableDocks.get(state.walls);
  if (!live) {
    live = new Set(state.targets);
    const queue = [...state.targets].map((target) => {
      const [x, y] = target.split(',').map(Number);
      return { x, y };
    });
    for (let index = 0; index < queue.length; index++) {
      const cell = queue[index];
      for (const delta of Object.values(DIRS)) {
        const box = { x: cell.x - delta.x, y: cell.y - delta.y };
        const worker = { x: box.x - delta.x, y: box.y - delta.y };
        if (live.has(key(box)) || isWall(state, box) || isWall(state, worker)) continue;
        queue.push(box);
        live.add(key(box));
      }
    }
    reachableDocks.set(state.walls, live);
  }
  return live.has(key(position));
}

export function isDeadlockPosition(state: State, pos: Position): boolean {
  return isDeadlockWith(state, state.boxes, pos);
}

function computeDeadlocks(state: State): Set<string> {
  const d = new Set<string>();
  state.boxes.forEach((b) => {
    const [x, y] = b.split(',').map(Number);
    const pos = { x, y };
    if (isDeadlockPosition(state, pos)) d.add(b);
  });
  return d;
}

export function move(state: State, dirKey: DirectionKey): State {
  const dir = DIRS[dirKey];
  if (!dir) return state;
  const next: Position = { x: state.player.x + dir.x, y: state.player.y + dir.y };
  const nextKey = key(next);
  if (isWall(state, next)) return state;
  const result = {
    ...state,
    player: { ...state.player },
    boxes: new Set(state.boxes),
    history: [...state.history],
    future: [],
  };
  result.history.push(cloneState(state));
  if (result.boxes.has(nextKey)) {
    const beyond: Position = { x: next.x + dir.x, y: next.y + dir.y };
    const beyondKey = key(beyond);
    if (isWallOrBox(state, beyond)) {
      result.history.pop();
      return state;
    }
    result.boxes.delete(nextKey);
    result.boxes.add(beyondKey);
    result.pushes += 1;
  }
  result.player = next;
  result.moves += 1;
  result.deadlocks = computeDeadlocks(result);
  return result;
}

export function undo(state: State): State {
  if (!state.history.length) return state;
  const prev = state.history[state.history.length - 1];
  const boxes = new Set(prev.boxes);
  const restored: State = {
    ...state,
    player: { ...prev.player },
    boxes,
    pushes: prev.pushes,
    moves: prev.moves,
    history: state.history.slice(0, -1),
    future: [...state.future, cloneState(state)],
  };
  restored.deadlocks = computeDeadlocks(restored);
  return restored;
}

export function redo(state: State): State {
  if (!state.future.length) return state;
  const next = state.future[state.future.length - 1];
  const boxes = new Set(next.boxes);
  const restored: State = {
    ...state,
    player: { ...next.player },
    boxes,
    pushes: next.pushes,
    moves: next.moves,
    history: [...state.history, cloneState(state)],
    future: state.future.slice(0, -1),
  };
  restored.deadlocks = computeDeadlocks(restored);
  return restored;
}

export function reset(lines: string[]): State {
  return loadLevel(lines);
}

export function reachable(state: State): Set<string> {
  const visited = new Set<string>();
  const q: Position[] = [state.player];
  visited.add(key(state.player));
  while (q.length) {
    const p = q.shift()!;
    Object.values(DIRS).forEach((d) => {
      const n = { x: p.x + d.x, y: p.y + d.y };
      const k = key(n);
      if (visited.has(k) || isWallOrBox(state, n)) return;
      if (state.boxes.has(k)) return; // cannot walk through boxes
      visited.add(k);
      q.push(n);
    });
  }
  return visited;
}

export function isSolved(state: State): boolean {
  let solved = state.boxes.size > 0;
  state.boxes.forEach((b) => {
    if (!state.targets.has(b)) {
      solved = false;
    }
  });
  return solved;
}


export function wouldDeadlock(state: State, dirKey: DirectionKey): boolean {
  const dir = DIRS[dirKey];
  if (!dir) return false;
  const next: Position = { x: state.player.x + dir.x, y: state.player.y + dir.y };
  const nextKey = key(next);
  if (!state.boxes.has(nextKey)) return false;
  const beyond: Position = { x: next.x + dir.x, y: next.y + dir.y };
  const beyondKey = key(beyond);
  if (isWallOrBox(state, beyond)) return false;
  const newBoxes = new Set(state.boxes);
  newBoxes.delete(nextKey);
  newBoxes.add(beyondKey);
  return isDeadlockWith(state, newBoxes, beyond);
}

function isDeadlockWith(state: State, boxes: Set<string>, pos: Position): boolean {
  if (state.targets.has(key(pos))) return false;
  if (!canReachDock(state, pos)) return true;
  // Adjacent movable crates alone do not imply a corner. A solid 2×2 block
  // made of walls and crates, however, cannot be pulled apart by pushing.
  const solid = (point: Position) => isWall(state, point) || boxes.has(key(point));
  return [-1, 1].some(dx => [-1, 1].some(dy =>
    solid({ x: pos.x + dx, y: pos.y }) &&
    solid({ x: pos.x, y: pos.y + dy }) &&
    solid({ x: pos.x + dx, y: pos.y + dy })
  ));
}

const serialize = (player: Position, boxes: Set<string>) => {
  const b = Array.from(boxes).sort().join(';');
  return `${player.x},${player.y}|${b}`;
};

export function findHint(state: State): DirectionKey | null {
  return findSolution(state)?.[0] ?? null;
}

type SearchNode = {
  player: Position;
  boxes: Set<string>;
  parent?: SearchNode;
  direction?: DirectionKey;
  cost: number;
};

// Ordinary breadth-first search minimizes moves. For minimum pushes walking
// has zero cost, so expand each walking region before the next push frontier.
function search(state: State, minimizePushes: boolean): SearchNode | null {
  if (!state.boxes.size || state.boxes.size > state.targets.size) return null;
  const first = { player: state.player, boxes: state.boxes, cost: 0 };
  const best = new Map([[serialize(first.player, first.boxes), 0]]);
  let frontier: SearchNode[] = [first];
  while (frontier.length) {
    const next: SearchNode[] = [];
    for (let i = 0; i < frontier.length; i++) {
      const current = frontier[i];
      if ([...current.boxes].every(box => state.targets.has(box))) return current;
      // Large custom maps can otherwise keep the UI thread busy indefinitely.
      if (best.size > 25000) return null;
      for (const direction of directionKeys) {
        const delta = DIRS[direction];
        const player = { x: current.player.x + delta.x, y: current.player.y + delta.y };
        if (isWall(state, player)) continue;
        let boxes = current.boxes;
        const pushing = boxes.has(key(player));
        if (pushing) {
          const beyond = { x: player.x + delta.x, y: player.y + delta.y };
          if (isWall(state, beyond) || boxes.has(key(beyond))) continue;
          boxes = new Set(boxes);
          boxes.delete(key(player));
          boxes.add(key(beyond));
          if (isDeadlockWith(state, boxes, beyond)) continue;
        }
        const step = pushing || !minimizePushes ? 1 : 0;
        const cost = current.cost + step;
        const id = serialize(player, boxes);
        if ((best.get(id) ?? Infinity) <= cost) continue;
        best.set(id, cost);
        (step ? next : frontier).push({ player, boxes, cost, parent: current, direction });
      }
    }
    frontier = next;
  }
  return null;
}

export function findSolution(state: State): DirectionKey[] | null {
  let node = search(state, false);
  if (!node) return null;
  const path: DirectionKey[] = [];
  while (node?.direction) {
    path.push(node.direction);
    node = node.parent ?? null;
  }
  return path.reverse();
}

export function findMinPushes(state: State): number | null {
  return search(state, true)?.cost ?? null;
}
