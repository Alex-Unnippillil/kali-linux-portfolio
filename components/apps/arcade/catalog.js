import { getAppGuide } from '../../../data/appGuides';
import { toolkit } from '../../../data/toolkit';
import { desktopLabs } from '../../../data/desktopLabs';

const toolIds = new Set(toolkit.map(tool => tool.id));
export const isToolkit = id => toolIds.has(id);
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
    Tools: [...toolIds],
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
  if (topics.has(id) || isToolkit(id)) return null;
  if (byId.has(id)) return '/games/arcade/' + id + '.webp';
  if (appIds.has(id)) return '/apps/collection/' + id.replace('/', '-') + '.webp';
  return null;
}

const aliases = new Map(toolkit.map(tool => [tool.id, tool.aliases]));
const normalize = value => value.toLowerCase().replace(/[\s_/-]+/g, '');
export function filterGames(items, genre, query, collection = categories) {
  const search = normalize(query);
  const visible = items.filter(({ id }) => genre === 'All' || collection[genre]?.includes(id));
  if (!search) return visible;
  // Prefer an exact title, ID or alias before partial matches when Enter launches the first row.
  const exact = visible.filter(({ id, title }) =>
    normalize(title || id) === search || normalize(id) === search ||
    aliases.get(id)?.some(alias => normalize(alias) === search),
  );
  const direct = visible.filter(({ id, title }) =>
    normalize(title || id).includes(search) || normalize(id).includes(search) ||
    aliases.get(id)?.some(alias => normalize(alias).includes(search)),
  );
  if (exact.length) return [...exact, ...direct.filter(item => !exact.includes(item))];
  if (direct.length || search.length < 3) return direct;
  const terms = query.trim().toLowerCase().split(/\s+/);
  return visible.filter(({ id }) => {
    const guide = getAppGuide(id);
    const text = guide ? (guide.start + ' ' + guide.tip).toLowerCase() : '';
    return terms.every(term => text.includes(term));
  });
}
