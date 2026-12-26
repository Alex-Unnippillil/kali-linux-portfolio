import { toolkit } from '../../data/toolkit';
import { desktopLabs } from '../../data/desktopLabs';
import { buildAppMetadata } from '../../lib/appRegistry';

/** Only the registry fields needed for discovery. Never invoke a screen to index it. */
export type LauncherEntry = {
  id: string;
  title: string;
  icon: string;
  category?: string;
  description?: string;
  aliases?: string[];
  tags?: string[];
  capabilities?: string[];
  favourite?: boolean;
  isFolder?: boolean;
  disabled?: boolean;
};

export const desktopIcon = (name: string) => `/themes/Kali/desktop/${name}.svg`;

const icons: Record<string, string> = {
  terminal: 'terminal',
  'serial-terminal': 'red-terminal',
  files: 'files',
  notepad: 'editor',
  firefox: 'browser',
  settings: 'settings',
};

const aliases: Record<string, string[]> = {
  terminal: ['terminal emulator', 'command line', 'bash'],
  files: ['file manager', 'file-explorer', 'explorer', 'thunar'],
  notepad: ['text editor', 'mousepad', 'gedit'],
  firefox: ['web browser'],
  vscode: ['vs code', 'code editor'],
  about: ['resume', 'cv', 'profile', 'Alex Unnippillil'],
  contact: ['email', 'message'],
  'project-gallery': ['projects'],
  'ble-sensor': ['bluetooth'],
  calculator: ['calc'],
  phaser_matter: ['phaser matter'],
  'color-picker': ['colour picker', 'eyedropper'],
  settings: ['preferences'],
};

export const defaultFavorites = [
  'terminal', 'serial-terminal', 'files', 'notepad', 'firefox', 'about',
  'project-gallery', 'contact', 'settings', 'vscode', 'spotify', 'youtube',
];

type Filter = (app: LauncherEntry) => boolean;
const ids = (...list: string[]): Filter => app => list.includes(app.id);
const group = (...list: string[]): Filter => app => !app.isFolder && list.includes(app.category || '');
const portfolio = ids('about', 'project-gallery', 'contact', 'x');
const media = ids('spotify', 'youtube', 'camera', 'screen-recorder', 'x');
const utilities = ids('calculator', 'converter', 'weather', 'weather-widget');
const security = group('recon', 'exploitation', 'forensics', 'labs');
const usual = (app: LauncherEntry) => !app.isFolder && !security(app);

// Related tools complement the featured activity for each topic.
const topics: [string, Filter][] = [
  ['Reconnaissance', group('recon')],
  ['Resource Development', ids('retention-planner', 'service-budget')],
  ['Initial Access', ids('beef', 'metasploit')],
  ['Execution', ids('metasploit', 'msf-post')],
  ['Persistence', ids('process-review', 'log-coverage')],
  ['Privilege Escalation', ids('msf-post')],
  ['Defense Evasion', ids('startup-audit', 'evidence-log')],
  ['Credential Access', ids('john', 'hydra', 'hashcat', 'reaver', 'mimikatz', 'mimikatz/offline')],
  ['Discovery', ids('nmap-nse', 'kismet', 'recon-ng', 'msf-post', 'ble-sensor')],
  ['Lateral Movement', ids('access-review', 'inventory-diff')],
  ['Collection', ids('wireshark', 'dsniff', 'ettercap', 'kismet', 'evidence-vault')],
  ['Command and Control', ids('beef')],
  ['Exfiltration', ids('traffic-baseline', 'log-coverage')],
  ['Impact', ids('service-budget', 'retention-planner')],
  ['Forensics', group('forensics')],
  ['Services and Other Tools', ids('security-tools', 'ssh', 'http', 'html-rewriter', 'plugin-manager', 'subnet-calculator')],
];

export type Category = {
  id: string;
  label: string;
  icon: string;
  matches?: Filter;
  featured?: string;
};

const primary: Category[] = [
  { id: 'favorites', label: 'Favorites', icon: desktopIcon('favorites') },
  { id: 'recent', label: 'Recently Used', icon: desktopIcon('recent') },
  { id: 'all', label: 'All Applications', icon: desktopIcon('all') },
  { id: 'usual', label: 'Usual Applications', icon: desktopIcon('usual'), matches: usual },
];

const subgroups: Category[] = [
  { id: 'portfolio', label: 'Portfolio', icon: '/themes/Yaru/apps/project-gallery.svg', matches: portfolio },
  { id: 'games', label: 'Games', icon: '/themes/Yaru/apps/game.svg', matches: group('games') },
  { id: 'utilities', label: 'Utilities', icon: '/themes/Yaru/apps/calc.svg', matches: app => app.category === 'utilities' || utilities(app) },
  { id: 'development', label: 'Development', icon: '/themes/Yaru/apps/vscode.png', matches: group('development') },
  { id: 'media', label: 'Media', icon: '/themes/Yaru/apps/youtube.svg', matches: media },
  { id: 'productivity', label: 'Productivity', icon: desktopIcon('editor'), matches: group('productivity') },
  { id: 'system', label: 'System', icon: desktopIcon('settings'), matches: group('system') },
  { id: 'folders', label: 'Folders', icon: desktopIcon('files'), matches: app => Boolean(app.isFolder) },
];

const toolsByTopic = new Map<number, string>(toolkit.map(tool => [tool.topic, tool.id]));
const numbered = topics.map(([label, matches], i) => ({
  id: `topic-${i + 1}`,
  label: `${String(i + 1).padStart(2, '0')} - ${label}`,
  icon: desktopIcon(String(i + 1)),
  featured: desktopLabs[i].id,
  matches: (app: LauncherEntry) => app.id === desktopLabs[i].id || app.id === toolsByTopic.get(i + 1) || matches(app),
}));

const collapsed = [...primary, ...numbered];
const expanded = [...primary, ...subgroups, ...numbered];
export const isSubgroup = (id: string) => subgroups.some(item => item.id === id);
export const categoriesFor = (id: string) => id === 'usual' || isSubgroup(id) ? expanded : collapsed;

const legacyIds = new Map([
  ['reconng', 'recon-ng'],
  ['word_search', 'word-search'],
  ['weather_widget', 'weather-widget'],
  ['metasploit-post', 'msf-post'],
  ['ascii_art', 'ascii-art'],
  ['resource_monitor', 'resource-monitor'],
]);
const normalizeId = (id: string) => legacyIds.get(id) ?? id;

export function indexLauncher(entries: readonly LauncherEntry[]) {
  const unique = new Map<string, LauncherEntry>();
  for (const entry of entries) {
    const id = normalizeId(entry.id);
    if (!unique.has(id) || entry.id === id) unique.set(id, { ...entry, id });
  }
  const items = Array.from(unique.values()).map(app => {
    const previous = Array.from(legacyIds).filter(([, id]) => id === app.id).map(([key]) => key);
    const names = [app.title, app.id, ...previous, ...(app.aliases || []), ...(aliases[app.id] || [])]
      .map(value => value.toLowerCase());
    const keywords = [
      ...names, app.category, app.description, buildAppMetadata(app).description,
      ...(app.tags || []), ...(app.capabilities || []),
      ...expanded.filter(item => item.matches?.(app)).map(item => item.label),
    ].join(' ').toLowerCase();
    const icon = icons[app.id] ? desktopIcon(icons[app.id]) : app.icon;
    return { ...app, icon, names, keywords };
  }).sort((a, b) => a.title.localeCompare(b.title, 'en'));

  const byId = new Map(items.map(app => [app.id, app]));
  const resolve = (list: string[]) =>
    Array.from(new Set(list.map(normalizeId))).flatMap(id => byId.get(id) ?? []);

  // Search the full catalog, even when a narrow category is selected.
  function search(value: string) {
    const query = value.trim().toLowerCase();
    const terms = query.split(/\s+/);
    const score = (names: string[]) => {
      if (names[0] === query || names[1] === query) return 4;
      if (names.includes(query)) return 3;
      if (names.some(name => name.startsWith(query))) return 2;
      if (names.some(name => name.includes(query))) return 1;
      return 0;
    };
    return items
      .filter(app => terms.every(term => app.keywords.includes(term)))
      .sort((a, b) => score(b.names) - score(a.names));
  }
  return { items, resolve, search };
}
