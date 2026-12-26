import { toolkit } from '../data/toolkit';
import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import ArcadeShelf from '../components/apps/arcade/ArcadeShelf';
import { appCollections, coverFor, filterGames, genres } from '../components/apps/arcade/catalog';
import { DEFAULT_DESKTOP_FOLDERS } from '../data/desktopFolders';
import { desktopLabs } from '../data/desktopLabs';

it('has a local cover and category for every game in the desktop folder', () => {
  const games = DEFAULT_DESKTOP_FOLDERS.find(folder => folder.id === 'desktop-folder-games')!.items;
  const items = games.map(id => ({ id, title: id }));
  expect(genres.slice(1).flatMap(genre => filterGames(items, genre, '')).map(game => game.id).sort())
    .toEqual([...games].sort());
  expect(fs.readdirSync('public/games/arcade').sort()).toEqual(games.map(id => id + '.webp').sort());
  for (const id of games) {
    expect(fs.readFileSync(path.join('public', coverFor(id)!)).toString('ascii', 8, 12)).toBe('WEBP');
  }
});

it('keeps custom shortcuts and shortcuts with failed art playable', () => {
  const open = jest.fn();
  const games = [
    { id: '2048', title: '2048', icon: '/2048.png' },
    { id: 'new-app', title: 'New App', icon: '/new.png' },
  ];
  render(<ArcadeShelf title="Games Arcade" games={games} open={open} />);
  const tile = screen.getByTitle('2048').querySelector('img')!;
  fireEvent.error(tile);
  expect(tile.getAttribute('src')).toContain('/2048.png');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'new_app' } });
  fireEvent.click(screen.getByTitle('New App'));
  expect(open).toHaveBeenCalledWith('new-app');
});

it('searches a mixed personal folder without suggesting game categories', () => {
  const open = jest.fn();
  const items = [
    { id: 'calculator', title: 'Calculator' },
    { id: '2048', title: '2048' },
    { id: 'custom', title: 'My shortcut', icon: '/custom.png' },
  ];
  render(<ArcadeShelf games={items} title="Favorites" folderId="new-folder-favorites" open={open} />);
  const search = screen.getByRole('searchbox', { name: 'Search shortcuts' });
  expect(screen.queryByRole('group', { name: /categories/i })).toBeNull();
  expect(screen.getByTitle('Calculator').querySelector('img')?.src).toContain('/apps/collection/calculator.webp');
  expect(screen.getByTitle('2048').querySelector('img')?.src).toContain('/games/arcade/2048.webp');
  expect(screen.getByTitle('My shortcut').querySelector('img')?.src).toContain('/custom.png');
  fireEvent.change(search, { target: { value: 'absent' } });
  expect(screen.getByRole('status')).toHaveTextContent('0 shortcuts');
  fireEvent.click(screen.getByRole('button', { name: 'Show all shortcuts' }));
  expect(search).toHaveFocus();
  fireEvent.change(search, { target: { value: 'calc' } });
  expect(screen.getByRole('status')).toHaveTextContent(/^1 shortcut$/);
  fireEvent.keyDown(search, { key: 'Enter' });
  expect(open).toHaveBeenCalledWith('calculator');
});

it.each([
  ['desktop-folder-workspace', 'files', 'Files', 'Open Files'],
  ['desktop-folder-utilities', 'calculator', 'Calculator', 'Open Calculator'],
  ['desktop-folder-games', 'snake', 'Snake', 'Play Snake'],
])('only offers an available quick launch in %s', (folderId, id, title, action) => {
  const open = jest.fn();
  const props = { folderId, title: 'Folder', open };
  const { rerender } = render(<ArcadeShelf {...props} games={[{ id, title }]} />);
  fireEvent.click(screen.getByRole('button', { name: action }));
  expect(open).toHaveBeenCalledWith(id);
  rerender(<ArcadeShelf {...props} games={[{ id: 'custom', title: 'My shortcut' }]} />);
  expect(screen.queryByRole('button', { name: action })).toBeNull();
  expect(screen.getByTitle('My shortcut')).toBeVisible();
});

it('clears search and category together, resets scrolling and restores search focus', () => {
  const games = [{ id: 'snake', title: 'Snake' }, { id: 'chess', title: 'Chess' }];
  render(<ArcadeShelf title="Games Arcade" games={games} open={jest.fn()} />);
  const search = screen.getByRole('searchbox');
  const header = search.closest('header')!;
  const pane = header.nextElementSibling!;
  fireEvent.click(screen.getByRole('button', { name: 'Action' }));
  fireEvent.change(search, { target: { value: 'sna' } });
  expect(screen.getByRole('status')).toHaveTextContent(/^1 game$/);
  expect(screen.queryByRole('button', { name: 'Play Snake' })).toBeNull();
  pane.scrollTop = 80;
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(search).toHaveFocus();
  expect(search).toHaveValue('');
  expect(pane.scrollTop).toBe(0);
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).toHaveTextContent(/^2 games$/);
  expect(screen.getByRole('button', { name: 'Play Snake' })).toBeVisible();
});

it('keeps each numbered practice app searchable and opens its registered ID', () => {
  const open = jest.fn();
  const games = [...desktopLabs, { id: 'custom', title: 'Personal shortcut' }];
  render(<ArcadeShelf games={games} title="Security Simulations" folderId="desktop-folder-security" open={open} />);
  expect(screen.getByText('Simulation only')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  expect(screen.getByRole('status')).toHaveTextContent(desktopLabs.length + ' apps');
  expect(screen.queryByTitle('Personal shortcut')).toBeNull();
  const search = screen.getByRole('searchbox');
  for (const lab of desktopLabs) {
    fireEvent.change(search, { target: { value: lab.title } });
    expect(screen.getByTitle(lab.title)).toHaveAccessibleName(lab.title);
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(open).toHaveBeenLastCalledWith(lab.id);
  }
});

for (const group of DEFAULT_DESKTOP_FOLDERS.filter(item => item.id !== 'desktop-folder-games')) {
  it(group.title + ' has one category and local artwork per built-in shortcut', () => {
    const catalog = appCollections[group.id as keyof typeof appCollections];
    expect(Object.values(catalog).flat().sort()).toEqual([...group.items].sort());
    const items = group.items.map(id => ({ id, title: id }));
    const open = jest.fn();
    render(<ArcadeShelf games={items} title={group.title} folderId={group.id} open={open} />);
    const search = screen.getByRole('searchbox');
    for (const [category, ids] of Object.entries(catalog)) {
      fireEvent.click(screen.getByRole('button', { name: category }));
      for (const id of ids) {
        if (toolkit.some(tool => tool.id === id)) {
          const icon = '/themes/Kali/tools/' + id + '.svg';
          expect(category).toBe('Tools');
          expect(coverFor(id)).toBeNull();
          expect(screen.getByTitle(id).querySelector('img')).toHaveAttribute('src', icon);
          expect(fs.existsSync(path.join('public', icon))).toBe(true);
          continue;
        }
        const lab = desktopLabs.find(topic => topic.id === id);
        if (lab) {
          const icon = '/themes/Kali/desktop/' + lab.topic + '.svg';
          expect(category).toBe('Practice');
          expect(coverFor(id)).toBeNull();
          expect(screen.getByTitle(id).querySelector('img')).toHaveAttribute('src', icon);
          expect(fs.existsSync(path.join('public', icon))).toBe(true);
          continue;
        }
        const cover = '/apps/collection/' + id.replace('/', '-') + '.webp';
        expect(screen.getByTitle(id).querySelector('img')?.src).toBe(new URL(cover, location.href).href);
        expect(fs.readFileSync(path.join('public', cover)).toString('ascii', 8, 12)).toBe('WEBP');
      }
    }
    fireEvent.keyDown(search, { key: 'Escape' });
    fireEvent.change(search, { target: { value: group.items[0] } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(open).toHaveBeenCalledWith(group.items[0]);
  });
}

it('finds a tool by alias or instructions within the selected folder filter', () => {
  const collection = appCollections['desktop-folder-security'];
  const items = toolkit.map(({ id, title }) => ({ id, title }));
  for (const query of ['sha256sum', 'reference digest']) {
    expect(filterGames(items, 'Tools', query, collection).map(item => item.id)).toEqual(['file-integrity']);
    expect(filterGames(items, 'Practice', query, collection)).toEqual([]);
  }
});

it('distinguishes local tools from the security practice activities', () => {
  render(<ArcadeShelf games={[...desktopLabs, ...toolkit]} title="Security Simulations" folderId="desktop-folder-security" open={jest.fn()} />);
  expect(screen.getByText('Tools and simulations')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
  expect(screen.getByText('Local tools')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent(toolkit.length + ' apps');
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  expect(screen.getByText('Simulation only')).toBeVisible();
});
