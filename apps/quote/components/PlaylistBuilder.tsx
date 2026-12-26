'use client';
import { readPreference, savePreference } from '../preferences';
import { useState, useMemo, useEffect } from 'react';

interface Quote {
  content: string;
  author: string;
  tags: string[];
}

interface PlaylistBuilderProps {
  quotes: Quote[];
  playlist: number[];
  setPlaylist: (ids: number[]) => void;
}

export default function PlaylistBuilder({ quotes, playlist, setPlaylist }: PlaylistBuilderProps) {
  const [search, setSearch] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [saved, setSaved] = useState<Record<string, number[]>>({});

  const [notice, setNotice] = useState('');
  const count = quotes.length;
  useEffect(() => {
    const stored = readPreference('quote-playlists');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return;
    setSaved(Object.fromEntries(Object.entries(stored).flatMap(([name, list]) => {
      if (!Array.isArray(list)) return [];
      const valid = list.filter(i => Number.isInteger(i) && i >= 0 && i < count);
      return valid.length ? [[name, Array.from(new Set(valid))]] : [];
    })));
  }, [count]);

  const persist = (next: Record<string, number[]>) => {
    setSaved(next);
    setNotice(savePreference('quote-playlists', next) ? '' : 'Changes are available only until this window closes.');
  };

  const items = useMemo(
    () =>
      quotes
        .map((q, i) => ({ q, i }))
        .filter(({ q }) =>
          q.content.toLowerCase().includes(search.toLowerCase()) ||
          q.author.toLowerCase().includes(search.toLowerCase()),
        ),
    [quotes, search],
  );

  const toggle = (i: number) => {
    setPlaylist(
      playlist.includes(i)
        ? playlist.filter((p) => p !== i)
        : [...playlist, i],
    );
  };

  const saveCurrent = () => {
    const name = playlistName.trim();
    if (!name || !playlist.length) return;
    persist({ ...saved, [name]: [...playlist] });
    setPlaylistName('');
  };

  const loadPlaylist = (name: string) => {
    const list = saved[name];
    if (list) setPlaylist(list);
  };

  const deletePlaylist = (name: string) => {
    const next = { ...saved };
    delete next[name];
    persist(next);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (playlist.length) url.searchParams.set('playlist', playlist.join(','));
    else url.searchParams.delete('playlist');
    window.history.replaceState(window.history.state, '', url.toString());
  }, [playlist]);

  return (
    <div className="w-full mt-4">
      <h2 className="text-lg mb-2">Playlist Builder</h2>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Find a quote for your playlist"
        aria-label="Find a quote for your playlist"
        className="px-2 py-1 mb-2 min-w-0 w-full rounded bg-slate-900 text-slate-100 border border-slate-600 min-h-10"
      />
      <ul className="max-h-40 overflow-auto border border-gray-700 rounded mb-2">
        {items.map(({ q, i }) => (
          <li
            key={i}
            className="px-2 py-1 flex justify-between items-center text-sm border-b border-gray-700 last:border-b-0"
          >
            <span className="flex-1 mr-2">
              {q.content.slice(0, 50)} - {q.author}
            </span>
            <button
              onClick={() => toggle(i)}
              className="px-3 py-1 min-h-9 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg"
            >
              {playlist.includes(i) ? 'Remove' : 'Add'}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 mb-2">
        <input
          value={playlistName}
          onChange={(e) => setPlaylistName(e.target.value)}
          placeholder="Playlist name"
          aria-label="Playlist name"
          className="px-2 py-1 min-w-0 w-full rounded bg-slate-900 text-slate-100 border border-slate-600 min-h-10"
        />
        <button
          onClick={saveCurrent}
          className="px-3 py-1 min-h-9 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg"
          disabled={!playlist.length || !playlistName.trim()}
        >
          Save
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {Object.keys(saved).length > 0 && (
        <div className="mb-2">
          <h3 className="text-md mb-1">Saved Playlists</h3>
          <ul className="max-h-32 overflow-auto border border-gray-700 rounded">
            {Object.entries(saved).map(([name, list]) => (
              <li
                key={name}
                className="px-2 py-1 text-sm border-b border-gray-700 last:border-b-0 flex justify-between items-center"
              >
                <span className="flex-1 mr-2 truncate">
                  {name} ({list.length})
                </span>
                <div className="flex gap-1">
                  <button
                    onClick={() => loadPlaylist(name)}
                    className="px-3 py-1 min-h-9 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg"
                  >
                    Load
                  </button>
                  <button
                    aria-label={`Delete playlist ${name}`}
                    onClick={() => deletePlaylist(name)}
                    className="px-3 py-1 min-h-9 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <h3 className="text-md mb-1">Current Playlist</h3>
      {!playlist.length && <p className="mb-2 text-sm">Add quotes above to start a playlist.</p>}
      <ol className="max-h-32 overflow-auto border border-gray-700 rounded">
        {playlist.map((i, idx) => (
          <li
            key={i}
            className="px-2 py-1 text-sm border-b border-gray-700 last:border-b-0 flex justify-between items-center"
          >
            <span className="flex-1 mr-2">
              {quotes[i]?.content.slice(0, 50)} - {quotes[i]?.author}
            </span>
            <button
              aria-label={`Remove quote ${idx + 1} from playlist`}
              onClick={() =>
                setPlaylist(playlist.filter((_, j) => j !== idx))
              }
              className="px-3 py-1 min-h-9 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg"
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

