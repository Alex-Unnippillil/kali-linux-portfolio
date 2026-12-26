// Utilities for solving Sudoku puzzles and generating hints.
const digits = '123456789';
const rows = 'ABCDEFGHI';
const cols = digits;

const cross = (a: string, b: string): string[] => {
  const result: string[] = [];
  for (const x of a) {
    for (const y of b) result.push(x + y);
  }
  return result;
};

const squares = cross(rows, cols);

const unitList: string[][] = [];
for (const r of rows) unitList.push(cross(r, cols));
for (const c of cols) unitList.push(cross(rows, c));
const rowBlocks = ['ABC', 'DEF', 'GHI'];
const colBlocks = ['123', '456', '789'];
for (const rs of rowBlocks) {
  for (const cs of colBlocks) unitList.push(cross(rs, cs));
}

const units: Record<string, string[][]> = {};
const peers: Record<string, Set<string>> = {};
for (const s of squares) {
  units[s] = unitList.filter((u) => u.includes(s));
  const p = new Set<string>();
  for (const u of units[s]) {
    for (const s2 of u) if (s2 !== s) p.add(s2);
  }
  peers[s] = p;
}

export interface Step {
  square: string;
  value: string;
  technique: string;
}

export type ExplainStep =
  | {
      kind: 'place';
      r: number;
      c: number;
      value: number;
      technique: string;
      reason: string;
      highlights: { r: number; c: number }[];
    }
  | {
      kind: 'eliminate';
      technique: string;
      reason: string;
      highlights: { r: number; c: number }[];
      eliminations: { r: number; c: number; remove: number[] }[];
    };

const gridValues = (grid: string): Record<string, string> => {
  const chars = grid.replace(/[^0-9\.]/g, '').split('');
  if (chars.length !== 81) throw new Error('Grid must be 81 chars');
  const res: Record<string, string> = {};
  squares.forEach((s, i) => (res[s] = chars[i] === '0' || chars[i] === '.' ? '.' : chars[i]));
  return res;
};

const assign = (
  values: Record<string, string>,
  s: string,
  d: string,
  steps?: Step[],
  technique = 'assign',
): Record<string, string> | false => {
  const other = values[s].replace(d, '');
  for (const d2 of other) {
    const res = eliminate(values, s, d2, steps);
    if (!res) return false;
  }
  if (steps && technique !== 'given') steps.push({ square: s, value: d, technique });
  return values;
};

const eliminate = (
  values: Record<string, string>,
  s: string,
  d: string,
  steps?: Step[],
): Record<string, string> | false => {
  if (!values[s].includes(d)) return values; // already eliminated
  values[s] = values[s].replace(d, '');
  if (values[s].length === 0) return false;
  if (values[s].length === 1) {
    const d2 = values[s];
    for (const s2 of peers[s]) {
      const res = eliminate(values, s2, d2, steps);
      if (!res) return false;
    }
    if (steps) steps.push({ square: s, value: d2, technique: 'single candidate' });
  }
  for (const u of units[s]) {
    const places = u.filter((s2) => values[s2].includes(d));
    if (places.length === 0) return false;
    if (places.length === 1) {
      if (!assign(values, places[0], d, steps, 'hidden single')) return false;
    }
  }
  return values;
};

const parseGrid = (grid: string, steps?: Step[]): Record<string, string> | false => {
  const values: Record<string, string> = {};
  squares.forEach((s) => (values[s] = digits));
  const gridVals = gridValues(grid);
  for (const s of squares) {
    const d = gridVals[s];
    if (digits.includes(d)) {
      if (!assign(values, s, d, steps, 'given')) return false;
    }
  }
  return values;
};

const solved = (values: Record<string, string>): boolean => squares.every((s) => values[s].length === 1);

const deepCopy = (obj: Record<string, string>): Record<string, string> => {
  const res: Record<string, string> = {};
  for (const k in obj) res[k] = obj[k];
  return res;
};

const search = (
  values: Record<string, string> | false,
  steps: Step[],
): Record<string, string> | false => {
  if (!values) return false;
  if (solved(values)) return values;
  let minSq: string | null = null;
  let minCount = 10;
  for (const s of squares) {
    const l = values[s].length;
    if (l > 1 && l < minCount) {
      minCount = l;
      minSq = s;
    }
  }
  if (!minSq) return false;
  for (const d of values[minSq]) {
    const snapshot = steps.length;
    steps.push({ square: minSq, value: d, technique: 'guess' });
    const newVals = search(assign(deepCopy(values), minSq, d, steps, 'guess'), steps);
    if (newVals) return newVals;
    steps.splice(snapshot);
  }
  return false;
};

const stringToBoard = (grid: string): number[][] => {
  const board: number[][] = [];
  for (let r = 0; r < 9; r++) {
    board.push([]);
    for (let c = 0; c < 9; c++) {
      const ch = grid[r * 9 + c];
      board[r][c] = ch === '.' || ch === '0' ? 0 : parseInt(ch, 10);
    }
  }
  return board;
};

const boardToString = (board: number[][]): string => board.flat().map((n) => (n === 0 ? '.' : String(n))).join('');

const squareToIndices = (s: string): [number, number] => [rows.indexOf(s[0]), cols.indexOf(s[1])];

/**
 * Solves a Sudoku board.
 * @param board - 9x9 puzzle grid where 0 represents an empty cell.
 * @returns The solved board and the steps taken to reach the solution.
 */
export const solve = (board: number[][]): { solution: number[][]; steps: Step[] } => {
  const grid = boardToString(board);
  const steps: Step[] = [];
  const values = parseGrid(grid, steps);
  if (!values) throw new Error('Invalid puzzle');
  const result = search(values, steps);
  if (!result) throw new Error('No solution');
  return { solution: stringToBoard(squares.map((s) => result[s]).join('')), steps };
};

/**
 * Rates a puzzle based on the number of guesses required.
 * @param board - Puzzle to evaluate.
 * @returns Difficulty rating and the solving steps.
 */
export const ratePuzzle = (board: number[][]): { difficulty: string; steps: Step[] } => {
  const { steps } = solve(board);
  const guesses = steps.filter((s) => s.technique === 'guess').length;
  let difficulty: string;
  if (guesses === 0) difficulty = 'easy';
  else if (guesses < 3) difficulty = 'medium';
  else difficulty = 'hard';
  return { difficulty, steps };
};

export const explainNextStep = (board: number[][]): ExplainStep | null => {
  const grid = boardToString(board);
  const values = parseGrid(grid);
  if (!values) return null;

  for (const s of squares) {
    const [r, c] = squareToIndices(s);
    if (board[r][c] !== 0) continue;
    if (values[s].length === 1) {
      const value = parseInt(values[s], 10);
      const occupied = (cells: number[]) => cells.filter(Boolean).sort().join(', ') || 'none';
      const boxRow = Math.floor(r / 3) * 3;
      const boxCol = Math.floor(c / 3) * 3;
      const row = occupied(board[r]);
      const column = occupied(board.map((line) => line[c]));
      const box = occupied(board.slice(boxRow, boxRow + 3).flatMap((line) => line.slice(boxCol, boxCol + 3)));
      return {
        kind: 'place',
        r,
        c,
        value,
        technique: 'single candidate',
        reason: `Row ${r + 1} has ${row}. Column ${c + 1} has ${column}. The box has ${box}. After ruling out these digits and resolving forced cells, only ${value} fits here.`,
        highlights: Array.from(peers[s]).map((peer) => {
          const [pr, pc] = squareToIndices(peer);
          return { r: pr, c: pc };
        }),
      };
    }
  }

  for (const u of unitList) {
    for (const d of digits) {
      const places = u.filter((s) => values[s].includes(d));
      if (places.length === 1) {
        const [r, c] = squareToIndices(places[0]);
        if (board[r][c] === 0) {
          return {
            kind: 'place',
            r,
            c,
            value: parseInt(d, 10),
            technique: 'hidden single',
            reason: `Row ${r + 1}, column ${c + 1} is the only place for ${d} in this ${u.every((cell) => cell[0] === places[0][0]) ? 'row' : u.every((cell) => cell[1] === places[0][1]) ? 'column' : 'box'}.`,
            highlights: u.map((sq) => {
              const [rr, cc] = squareToIndices(sq);
              return { r: rr, c: cc };
            }),
          };
        }
      }
    }
  }

  for (const u of unitList) {
    const pairSquares = u.filter((s) => values[s].length === 2);
    const seen: Record<string, string> = {};
    for (const s of pairSquares) {
      const val = values[s];
      if (seen[val]) {
        const other = seen[val];
        const digitsPair = val.split('').map((n) => parseInt(n, 10));
        const pairCells = [s, other];
        const eliminations = u
          .filter((sq) => !pairCells.includes(sq) && digitsPair.some((d) => values[sq].includes(String(d))))
          .map((sq) => {
            const [r, c] = squareToIndices(sq);
            const remove = digitsPair.filter((d) => values[sq].includes(String(d)));
            return { r, c, remove };
          })
          .filter((e) => e.remove.length > 0);
        if (eliminations.length > 0) {
          return {
            kind: 'eliminate',
            technique: 'naked pair',
            reason: 'Pair restricts these digits to the highlighted cells, so they can be removed elsewhere.',
            highlights: pairCells.map((sq) => {
              const [r, c] = squareToIndices(sq);
              return { r, c };
            }),
            eliminations,
          };
        }
      }
      seen[val] = s;
    }
  }

  return null;
};

/**
 * Provides a hint for the given board.
 * @param board - Current puzzle state.
 * @returns A hint describing a single move or pair, or null if none found.
 */
export const getHint = (
  board: number[][],
):
  | { type: 'single'; r: number; c: number; value: number; technique: string }
  | { type: 'pair'; cells: { r: number; c: number }[]; values: number[]; technique: string }
  | null => {
  const step = explainNextStep(board);
  if (!step) return null;

  if (step.kind === 'place') {
    return {
      type: 'single',
      r: step.r,
      c: step.c,
      value: step.value,
      technique: step.technique,
    };
  }

  return {
    type: 'pair',
    cells: step.highlights,
    values: Array.from(new Set(step.eliminations.flatMap((e) => e.remove))),
    technique: step.technique,
  };
};

export const utils = { boardToString, stringToBoard };

const sudokuSolver = { solve, ratePuzzle, getHint, explainNextStep };
export default sudokuSolver;
