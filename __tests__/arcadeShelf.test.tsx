import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import ArcadeShelf from '../components/apps/arcade/ArcadeShelf';
import { appCollections, coverFor, filterGames, genres } from '../components/apps/arcade/catalog';
import { DEFAULT_DESKTOP_FOLDERS } from '../data/desktopFolders';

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

for (const group of DEFAULT_DESKTOP_FOLDERS.filter(item => item.id !== 'desktop-folder-games')) {
  it(group.title + ' has one category and original cover per built-in shortcut', () => {
    const catalog = appCollections[group.id as keyof typeof appCollections];
    expect(Object.values(catalog).flat().sort()).toEqual([...group.items].sort());
    const items = group.items.map(id => ({ id, title: id }));
    const open = jest.fn();
    render(<ArcadeShelf games={items} title={group.title} folderId={group.id} open={open} />);
    const search = screen.getByRole('searchbox');
    for (const [category, ids] of Object.entries(catalog)) {
      fireEvent.click(screen.getByRole('button', { name: category }));
      for (const id of ids) {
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
