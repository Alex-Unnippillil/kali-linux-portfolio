import { defineConfig, devices } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from './data/desktopFolders';
import base from './playwright.config';

const folders = DEFAULT_DESKTOP_FOLDERS.filter(item => item.id !== 'desktop-folder-games');
if (!folders.length || folders.some(folder => !folder.items.length)) {
  throw new Error('The application folders must have launch targets');
}
const escapePattern = (id: string) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const names = folders.flatMap(folder => [folder.id, ...folder.items]).map(escapePattern);
const titles = folders.map(folder => escapePattern(folder.title));

export default defineConfig({
  ...base,
  workers: 3,
  timeout: 45000,
  retries: 0,
  testDir: './tests',
  testMatch: [
    '**/desktop-workflows.spec.ts', '**/apps.smoke.spec.ts',
    '**/portfolio/folder-layout.spec.ts', '**/portfolio/workspace-*.spec.ts',
    '**/portfolio/simulation-layout.spec.ts', '**/portfolio/utilities-polish.spec.ts',
    '**/portfolio/spotify.spec.ts', '**/portfolio/about-layout.spec.ts',
    '**/portfolio/youtube-responsive.spec.ts', '**/portfolio/x-profile.spec.ts',
    '**/portfolio/settings-control-center.spec.ts', '**/portfolio/repository-editor.spec.ts',
    '**/portfolio/task-files.spec.ts', '**/portfolio/saved-work.spec.ts',
  ],
  grep: new RegExp([
    '^(?!.*(?:apps\\.smoke|desktop-workflows|folder-layout)\\.spec\\.ts )',
    'folder-layout\\.spec\\.ts (' + titles.join('|') + ') ',
    '(?:desktop workflow for|restores and reopens) (' + names.join('|') + ')$',
    'each registered launch target has an interaction scenario',
  ].join('|')),
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
