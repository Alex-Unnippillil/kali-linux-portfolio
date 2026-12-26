import { desktopLabs } from '../../../data/desktopLabs';

const topics = new Map(desktopLabs.map(({ id, topic }) => [id, topic]));
export const topicFor = id => topics.get(id);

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

export const appCollections = {
  'desktop-folder-workspace': {
    Work: ['vscode', 'todoist', 'sticky_notes', 'notepad', 'files', 'trash'],
    Media: ['firefox', 'x', 'youtube', 'spotify', 'screen-recorder'],
    System: ['settings', 'terminal', 'serial-terminal', 'resource-monitor'],
    Profile: ['about', 'contact'],
  },
  'desktop-folder-utilities': {
    Tools: ['calculator', 'converter', 'clipboard-manager', 'timer_stopwatch', 'password_generator', 'subnet-calculator'],
    Creative: ['color-picker', 'camera', 'qr', 'figlet', 'ascii-art', 'input-lab'],
    Widgets: ['project-gallery', 'quote', 'weather', 'weather-widget'],
  },
  'desktop-folder-security': {
    Practice: [...topics.keys()],
    Network: ['wireshark', 'dsniff', 'ettercap', 'ble-sensor', 'kismet', 'reaver', 'nmap-nse', 'ssh', 'http'],
    Labs: ['metasploit', 'msf-post', 'hydra', 'john', 'hashcat', 'beef', 'mimikatz', 'mimikatz/offline', 'html-rewriter'],
    Reports: ['nessus', 'nikto', 'openvas', 'recon-ng', 'security-tools'],
    Analysis: ['ghidra', 'radare2', 'autopsy', 'volatility', 'evidence-vault', 'plugin-manager'],
  },
};

const appIds = new Set(Object.values(appCollections).flatMap(collection => Object.values(collection).flat()));

export const genres = ['All', ...Object.keys(categories)];
const byId = new Map(Object.entries(categories).flatMap(([genre, ids]) =>
  ids.map(id => [id, genre]),
));

export function coverFor(id) {
  if (topics.has(id)) return null;
  if (byId.has(id)) return '/games/arcade/' + id + '.webp';
  if (appIds.has(id)) return '/apps/collection/' + id.replace('/', '-') + '.webp';
  return null;
}

const normalize = value => value.toLowerCase().replace(/[\s_/-]+/g, '');
export function filterGames(items, genre, query, collection = categories) {
  const search = normalize(query);
  return items.filter(({ id, title }) =>
    (genre === 'All' || collection[genre]?.includes(id)) &&
    (normalize(title || id).includes(search) || normalize(id).includes(search)),
  );
}
