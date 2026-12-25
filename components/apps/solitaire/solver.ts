import {
  GameState,
  drawFromStock,
  moveWasteToTableau,
  moveTableauToTableau,
  moveToFoundation,
  isWin,
} from './engine';

export type SolverMove =
  | { type: 'draw' }
  | { type: 'wasteToFoundation' }
  | { type: 'tableauToFoundation'; from: number }
  | { type: 'wasteToTableau'; to: number }
  | { type: 'tableauToTableau'; from: number; index: number; to: number };

const search = (
  initial: GameState,
  maxSteps: number,
  foundationsOnly: boolean,
): SolverMove[] => {
  const moves: SolverMove[] = [];
  let state = initial;

  for (let step = 0; step < maxSteps && !isWin(state); step += 1) {
    // Waste to foundation
    let next = moveToFoundation(state, 'waste', null);
    if (next !== state) {
      moves.push({ type: 'wasteToFoundation' });
      state = next;
      continue;
    }
    // Tableau to foundation
    let moved = false;
    for (let i = 0; i < state.tableau.length; i += 1) {
      next = moveToFoundation(state, 'tableau', i);
      if (next !== state) {
        moves.push({ type: 'tableauToFoundation', from: i });
        state = next;
        moved = true;
        break;
      }
    }
    if (moved) continue;
    if (foundationsOnly) {
      if (state.waste.length || !state.stock.length) return [];
      moves.push({ type: 'draw' });
      state = drawFromStock(state);
      continue;
    }
    // Waste to tableau
    for (let i = 0; i < state.tableau.length; i += 1) {
      next = moveWasteToTableau(state, i);
      if (next !== state) {
        moves.push({ type: 'wasteToTableau', to: i });
        state = next;
        moved = true;
        break;
      }
    }
    if (moved) continue;
    // Tableau to tableau
    for (let from = 0; from < state.tableau.length && !moved; from += 1) {
      const pile = state.tableau[from];
      for (let index = 0; index < pile.length; index += 1) {
        if (!pile[index].faceUp) continue;
        // Only transfer a run when it uncovers a card. This prevents
        // moving the same run back and forth between suitable columns.
        if (index > 0 && pile[index - 1].faceUp) continue;
        for (let to = 0; to < state.tableau.length; to += 1) {
          if (to === from || (!index && !state.tableau[to].length)) continue;
          next = moveTableauToTableau(state, from, index, to);
          if (next !== state) {
            moves.push({ type: 'tableauToTableau', from, index, to });
            state = next;
            moved = true;
            break;
          }
        }
        if (moved) break;
      }
    }
    if (moved) continue;
    // Draw from stock
    next = drawFromStock(state);
    if (next === state) break;
    moves.push({ type: 'draw' });
    state = next;
  }
  return isWin(state) ? moves : [];
};

export const solve = (initial: GameState, maxSteps = 1000): SolverMove[] => {
  const direct = search(initial, maxSteps, true);
  return direct.length ? direct : search(initial, maxSteps, false);
};

export default solve;

