// A new registered game still appears in All with its normal launcher icon.
const categories = {
  Action: [
    'asteroids', 'breakout', 'car-racer', 'flappy-bird', 'frogger', 'lane-runner',
    'pacman', 'phaser_matter', 'pinball', 'platformer', 'pong', 'snake',
    'space-invaders', 'tower-defense',
  ],
  Puzzles: [
    '2048', 'candy-crush', 'hangman', 'memory', 'minesweeper', 'nonogram',
    'simon', 'sokoban', 'sudoku', 'tetris', 'word-search', 'wordle',
  ],
  Tabletop: [
    'battleship', 'blackjack', 'checkers', 'chess', 'connect-four', 'gomoku',
    'reversi', 'solitaire', 'tictactoe',
  ],
};

export const genres = ['All', ...Object.keys(categories)];
const byId = new Map(Object.entries(categories).flatMap(([genre, ids]) =>
  ids.map(id => [id, genre]),
));

export const coverFor = id => byId.has(id) ? `/games/arcade/${id}.webp` : null;

const normalize = value => value.toLowerCase().replace(/[\s_-]+/g, '');
export function filterGames(items, genre, query) {
  const search = normalize(query);
  return items.filter(({ id, title }) =>
    (genre === 'All' || byId.get(id) === genre) &&
    (normalize(title || id).includes(search) || normalize(id).includes(search)),
  );
}
