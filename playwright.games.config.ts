import { defineConfig, devices } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from './data/desktopFolders';
import base from './playwright.config';

const folder = DEFAULT_DESKTOP_FOLDERS.find(item => item.id === 'desktop-folder-games');
if (!folder?.items.length) throw new Error('The game folder must have launch targets');
const names = [folder.id, ...folder.items].map(id => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

// Reuse the canonical workflows and window checks. Also collect the game
// interaction suites, which include touch-only layouts and standalone routes.
export default defineConfig({
  ...base,
  workers: 3,
  timeout: 45000,
  retries: 0,
  testDir: './tests',
  testMatch: [
    '**/desktop-workflows.spec.ts', '**/apps.smoke.spec.ts',
    '**/arcade-touch.spec.ts', '**/solitaire-variants.spec.ts',
    '**/tabletop-landscape.spec.ts', '**/portfolio/puzzle-windows.spec.ts',
    '**/portfolio/word-search-page.spec.ts',
    '**/portfolio/arcade.spec.ts', '**/portfolio/arcade-bindings.spec.ts', '**/portfolio/puzzle-arcade.spec.ts',
    '**/blackjack.smoke.spec.ts', '**/game2048-settings.spec.ts',
    '**/phaser-matter.spec.ts', '**/pong.spec.ts', '**/reversi.spec.ts',
    '**/tetris.spec.ts', '**/tower-defense.spec.ts',
    '**/portfolio/connect-four-series.spec.ts', '**/portfolio/hangman-round.spec.ts',
    '**/portfolio/pinball-app-polish.spec.ts', '**/portfolio/folder-layout.spec.ts',
  ],
  grep: new RegExp([
    // Include every test in the dedicated suites, even when a title changes.
    '^(?!.*(?:apps\\.smoke|desktop-workflows|folder-layout)\\.spec\\.ts )',
    'folder-layout\\.spec\\.ts ' + folder.title.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + ' ',
    '(?:desktop workflow for|restores and reopens) (' + names.join('|') + ')$',
    'each registered launch target has an interaction scenario',
  ].join('|')),
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
