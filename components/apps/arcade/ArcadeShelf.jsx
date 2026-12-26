import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { appCollections, coverFor, filterGames, genres } from './catalog';
import styles from './arcade.module.css';

const normalizeIcon = (icon) => {
  if (!icon || typeof icon !== 'string') return '/themes/Yaru/system/folder.png';
  if (/^(https?:|data:)/i.test(icon)) return icon;
  const sanitized = icon.replace(/^\.\//, '').replace(/^\/+/, '');
  return sanitized.startsWith('/') ? sanitized : `/${sanitized}`;
};

function FolderCover({ id, icon, apps }) {
  const [failed, setFailed] = useState(false);
  const source = !failed && coverFor(id);
  return (
    <span className={styles.art}>
      <Image
        src={source || normalizeIcon(icon)}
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
  const filters = arcade ? genres : collection ? ['All', ...Object.keys(collection)] : null;
  const noun = arcade ? 'games' : collection ? 'apps' : 'shortcuts';
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const results = filterGames(games, genre, query, collection);
  const input = useRef(null);
  const grid = useRef(null);
  const pane = useRef(null);
  const reset = () => {
    setGenre('All');
    setQuery('');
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
        <h2>
          {!arcade ? (
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="2" />
              <rect x="14" y="3" width="7" height="7" rx="2" />
              <rect x="3" y="14" width="7" height="7" rx="2" />
              <rect x="14" y="14" width="7" height="7" rx="2" />
            </svg>
          ) : <svg width="26" height="24" viewBox="0 0 26 24" fill="none" aria-hidden="true">
            <path d="M9 5h8c3 0 5 2 6 7l1 5c.5 3-3 4-5 2l-3-3h-6l-3 3c-2 2-5.5 1-5-2l1-5c1-5 3-7 6-7Z" fill="currentColor" />
            <path d="M6 11h5m-2.5-2.5v5" stroke="#081627" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="16" cy="12" r="1.25" fill="#081627" />
            <circle cx="19" cy="9.5" r="1.25" fill="#081627" />
          </svg>}
          {title}
        </h2>
        {filters && (
          <div className={styles.filter} role="group" aria-label={arcade ? 'Game categories' : 'App categories'}>
            {filters.map(name => (
              <button type="button" key={name} aria-pressed={name === genre}
                onClick={() => { setGenre(name); pane.current.scrollTop = 0; }}>
                {name}
              </button>
            ))}
          </div>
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
        <span className="sr-only" role="status">{results.length} {results.length === 1 ? noun.slice(0, -1) : noun}</span>
        {results.length ? (
          <div ref={grid} className={styles.grid}>
            {results.map(({ id, title: name, icon }, i) => (
              <button
                key={id} type="button" title={name || id} className={styles.game}
                onKeyDown={e => move(e, i)} onClick={() => open(id)}
              >
                <FolderCover apps={!arcade} id={id} icon={icon} />
                <span className={styles.name}>{name || id}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            No matching {noun}
            <button type="button" onClick={reset}>Show all {noun}</button>
          </div>
        )}
      </div>
    </section>
  );
}
