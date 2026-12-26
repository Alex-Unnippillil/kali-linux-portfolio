import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { readRecentAppIds } from '../../../utils/recentStorage';
import { getAppGuide } from '../../../data/appGuides';
import { appCollections, coverFor, filterGames, genres, isToolkit, topicFor } from './catalog';
import styles from './arcade.module.css';

const folders = {
  'desktop-folder-workspace': {
    symbol: 'M3 4h18v13H3z M8 21h8m-4-4v4M3 8h18M9 8v9',
    shortcut: 'files',
  },
  'desktop-folder-utilities': {
    symbol: 'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    shortcut: 'calculator',
  },
  'desktop-folder-security': {
    symbol: 'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5z M8.5 12l2.5 2.5 5-5',
    note: 'Simulation only',
  },
  'desktop-folder-games': {
    symbol: 'M8 5h8c3 0 4.5 2 5.5 7l.5 4c.5 4-2 5-5 2l-2-2H9l-2 2c-3 3-5.5 2-5-2l.5-4C3.5 7 5 5 8 5Z M6 11h4M8 9v4m7-1h.1M18 10h.1',
    shortcut: 'snake',
  },
};

function FolderMark({ symbol }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
        <path d={symbol || 'M2 5h8l2 2h10v13H2z M2 10h20'} />
      </svg>
    </span>
  );
}

const normalizeIcon = (icon) => {
  if (!icon || typeof icon !== 'string') return '/themes/Yaru/system/folder.png';
  if (/^(https?:|data:)/i.test(icon)) return icon;
  const sanitized = icon.replace(/^\.\//, '').replace(/^\/+/, '');
  return sanitized.startsWith('/') ? sanitized : `/${sanitized}`;
};

function FolderCover({ id, icon, apps }) {
  const [failed, setFailed] = useState(false);
  const source = !failed && coverFor(id);
  const topic = topicFor(id);
  return (
    <span aria-hidden="true" className={styles.art} data-topic={topic ? String(topic).padStart(2, '0') : undefined}>
      <Image
        src={isToolkit(id) ? `/themes/Kali/tools/${id}.svg` : topic ? `/themes/Kali/desktop/${topic}.svg` : source || normalizeIcon(icon)}
        width={544}
        height={320}
        alt=""
        unoptimized
        className={source ? styles.cover : styles.icon}
        onError={source ? () => setFailed(true) : undefined}
      />
      <span aria-hidden="true" className={apps ? styles.launch : styles.play} />
    </span>
  );
}

export default function ArcadeShelf({ games, title, open, folderId = 'desktop-folder-games' }) {
  const arcade = folderId === 'desktop-folder-games';
  const collection = appCollections[folderId];
  const recentLabel = arcade ? 'Recently Played' : folderId==='desktop-folder-workspace' ? 'Recent' : null;
  const filters = arcade ? [...genres, recentLabel] : collection ? ['All', ...Object.keys(collection), ...(recentLabel ? [recentLabel] : [])] : null;
  const [recent, setRecent] = useState([]);
  const noun = arcade ? 'games' : collection ? 'apps' : 'shortcuts';
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const history = genre===recentLabel;
  const visible = history ? recent.map(id=>games.find(game=>game.id===id)).filter(Boolean) : games;
  const results = filterGames(visible, history?'All':genre, query, collection);
  const hint = (id, title) => {
    if (folderId!=='desktop-folder-utilities' || !query.trim()) return null;
    const normalize = text => text.toLowerCase().replace(/[\s_/-]+/g, '');
    if ([title||id, id].some(text=>normalize(text).includes(normalize(query)))) return null;
    const guide=getAppGuide(id);
    return guide && [guide.start,guide.tip].find(text=>query.trim().toLowerCase().split(/\s+/).every(term=>text.toLowerCase().includes(term))) || guide?.start;
  };
  const folder = folders[folderId];
  const hasTools = results.some(item => isToolkit(item.id));
  const shortcut = folder?.shortcut && games.find(item => item.id === folder.shortcut);
  const filtering = genre !== 'All' || query.length > 0;
  const input = useRef(null);
  const grid = useRef(null);
  const pane = useRef(null);
  const reset = () => {
    setGenre('All');
    setQuery('');
    pane.current.scrollTop = 0;
    input.current?.focus();
  };

  const move = (event, index) => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    const buttons = grid.current.children;
    // Measure the actual row after a window resize or a change of zoom.
    const columns = Array.from(buttons).findIndex(b => b.offsetTop !== buttons[0].offsetTop);
    const stride = columns < 0 ? buttons.length : columns;
    const next = {
      ArrowLeft: index - 1, ArrowRight: index + 1,
      ArrowUp: index - stride, ArrowDown: index + stride,
      Home: 0, End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus();
  };

  return (
    <section className={styles.shelf} data-folder={folderId} aria-label={title}>
      <header className={styles.header}>
        <div className={styles.identity}>
          <FolderMark symbol={folder?.symbol} />
          <div>
            <h2>{title}</h2>
            <div className={styles.details}>
              <span role="status">{results.length} {results.length === 1 ? noun.slice(0, -1) : noun}</span>
              {folder?.note && <span>{hasTools ? (genre === 'Tools' ? 'Local tools' : 'Tools and simulations') : folder.note}</span>}
            </div>
          </div>
        </div>
        {filters && (
          <div className={styles.filter} role="group" aria-label={arcade ? 'Game categories' : 'App categories'}>
            {filters.map(name => (
              <button type="button" key={name} aria-pressed={name === genre}
                onClick={() => { if (name===recentLabel) setRecent([...new Set(readRecentAppIds())]); setGenre(name); pane.current.scrollTop = 0; }}>
                {name}
              </button>
            ))}
          </div>
        )}
        {filtering ? (
          <button type="button" className={styles.action} onClick={reset}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M4 4l8 8M4 12l8-8" />
            </svg>
            Clear filters
          </button>
        ) : shortcut && (
          <button type="button" className={styles.action} onClick={() => open(shortcut.id)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12l8-8M4 4h8v8" />
            </svg>
            {arcade ? 'Play' : 'Open'} {shortcut.title || shortcut.id}
          </button>
        )}
        <label className={styles.search}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="8" cy="8" r="5.7" /><path d="m12 12 5 5" strokeLinecap="round" />
          </svg>
          <input
            ref={input}
            type="search"
            aria-label={'Search ' + noun}
            placeholder={'Search ' + noun}
            enterKeyHint="go"
            value={query}
            onChange={e => { setQuery(e.target.value); pane.current.scrollTop = 0; }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Escape') reset();
              else if (e.key === 'Enter' && results.length) open(results[0].id);
              else if (e.key === 'ArrowDown') grid.current?.firstElementChild?.focus();
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
        </label>
      </header>
      <div ref={pane} className={styles.pane}>
        {results.length ? (
          <div ref={grid} className={styles.grid}>
            {results.map(({ id, title: name, icon }, i) => (
              <button
                key={id} type="button" title={name || id} className={styles.game}
                onKeyDown={e => move(e, i)} onClick={() => open(id)}
              >
                <FolderCover apps={!arcade} id={id} icon={icon} />
                <span className={styles.name}>{name || id}</span>
                {hint(id,name) && <small className={styles.match}>{hint(id,name)}</small>}
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            {history && !query ? 'No recent ' : 'No matching '}{noun}
            <button type="button" onClick={reset}>Show all {noun}</button>
          </div>
        )}
      </div>
    </section>
  );
}
