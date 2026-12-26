import React from 'react';
import { act, render } from '@testing-library/react';
import apps, { displayDesktopFolder } from '../apps.config';
import { Desktop } from '../components/screen/desktop';

const contentsKey = 'desktop_folder_contents';
const customId = 'new-folder-example';
const custom = { id: customId, name: 'Example' };
const calculator = { id: 'calculator', title: 'Calculator', icon: '/themes/Yaru/apps/calc.svg' };

function mountDesktop() {
  const ref = React.createRef<Desktop>();
  const { unmount } = render(<Desktop ref={ref} />);
  return { desktop: ref.current!, unmount };
}

beforeEach(() => {
  // Exercise React's actual batched startup and storage callbacks without rendering windows.
  jest.spyOn(Desktop.prototype, 'render').mockReturnValue(null);
  localStorage.setItem('new_folders', JSON.stringify([custom]));
  localStorage.setItem('desktop:show-default-folders', 'true');
});

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
  const index = apps.findIndex(app => app.id === customId);
  if (index !== -1) apps.splice(index, 1);
});

test('the clean desktop still exposes saved folders and keeps defaults accessible', () => {
  localStorage.removeItem('desktop:show-default-folders');
  const { desktop } = mountDesktop();
  expect(desktop.state.desktop_apps).toContain(customId);
  expect(desktop.state.desktop_apps).not.toContain('desktop-folder-games');
  expect(desktop.getFolderContext('desktop-folder-games').folderItems).toContainEqual(
    expect.objectContaining({ id: '2048' }),
  );
  act(() => desktop.toggleDefaultFolders());
  expect(desktop.state.desktop_apps).toContain('desktop-folder-games');
  expect(localStorage.getItem('desktop:show-default-folders')).toBe('true');
});

test('restores saved shortcuts before filling missing defaults and keeps deliberate empty folders', () => {
  localStorage.setItem(contentsKey, JSON.stringify({
    [customId]: [calculator],
    'desktop-folder-utilities': [],
  }));
  const { desktop } = mountDesktop();
  expect(desktop.getFolderContext(customId).folderItems).toEqual([calculator]);
  expect(desktop.getFolderContext('desktop-folder-utilities').folderItems).toEqual([]);
  expect(desktop.getFolderContext('desktop-folder-games').folderItems).toContainEqual(
    expect.objectContaining({ id: '2048' }),
  );
  expect(JSON.parse(localStorage.getItem(contentsKey)!)[customId]).toEqual([calculator]);
});

test('restored folders use the same renderer as newly created folders and retain a drop on remount', () => {
  const { desktop, unmount } = mountDesktop();
  expect(desktop.getAppById(customId).screen).toBe(displayDesktopFolder);
  act(() => desktop.moveIconIntoFolder('desktop-folder-games', customId));
  unmount();
  const restored = mountDesktop().desktop;
  expect(restored.getFolderContext(customId).folderItems).toContainEqual(
    expect.objectContaining({ id: 'desktop-folder-games' }),
  );
  expect(restored.state.desktop_apps).not.toContain('desktop-folder-games');
});

test('resolves legacy IDs through the registry, ignoring stale, duplicate and invalid entries', () => {
  localStorage.setItem(contentsKey, JSON.stringify({
    [customId]: [null, 'missing', customId, 'calculator', { id: 'calculator' }, { id: 123 }],
    'missing-folder': ['desktop-folder-games'],
  }));
  const { desktop } = mountDesktop();
  expect(desktop.getFolderContext(customId).folderItems).toEqual([calculator]);
  expect(desktop.state.desktop_apps).toContain('desktop-folder-games');
});

test('a damaged saved layout still shows built-in folders without overwriting the original data', () => {
  localStorage.setItem(contentsKey, '{unfinished');
  localStorage.setItem('new_folders', '{damaged');
  const { desktop } = mountDesktop();
  expect(desktop.state.desktop_apps).toContain('desktop-folder-games');
  expect(localStorage.getItem(contentsKey)).toBe('{unfinished');
  expect(localStorage.getItem('new_folders')).toBe('{damaged');
});

test('older layouts pick up newly registered shortcuts but never duplicate a moved item', () => {
  localStorage.setItem(contentsKey, JSON.stringify({
    [customId]: ['calculator', '2048'],
    'desktop-folder-games': ['chess'],
  }));
  const { desktop } = mountDesktop();
  const games = desktop.getFolderContext('desktop-folder-games').folderItems;
  expect(games).toContainEqual(expect.objectContaining({ id: 'phaser_matter' }));
  expect(games).not.toContainEqual(expect.objectContaining({ id: '2048' }));
  expect(desktop.getFolderContext('desktop-folder-utilities').folderItems).not.toContainEqual(calculator);
  expect(desktop.getFolderContext(customId).folderItems).toHaveLength(2);
});

test('a circular saved folder link cannot hide both folders from the desktop', () => {
  localStorage.setItem(contentsKey, JSON.stringify({
    [customId]: ['desktop-folder-games'],
    'desktop-folder-games': [customId],
  }));
  const { desktop } = mountDesktop();
  expect(desktop.state.desktop_apps.some((id: string) =>
    id === customId || id === 'desktop-folder-games',
  )).toBe(true);
});
