import { useEffect, useId, useState } from 'react';
import EmbedFrame from '../EmbedFrame';
import { useSettings } from '../../hooks/useSettings';
import playlists from '../../public/spotify-playlists.json';
import styles from './spotify.module.css';

const featured = '37i9dQZEVXcCKlDWFOXnz9';
const choices = { featured, ...playlists };
const storageKey = 'spotify:playlist';
export const SPOTIFY_EMBED_URL = 'https://open.spotify.com/embed/playlist/' + featured;

export function SpotifyEmbed({ className = '', containerClassName = '' }) {
  const { allowNetwork, setAllowNetwork } = useSettings();
  const privacyHint = useId();
  const [choice, setChoice] = useState('featured');
  const [playerRequested, setPlayerRequested] = useState(false);
  const [compact, setCompact] = useState(false);
  const [online, setOnline] = useState(true);
  const [storageNotice, setStorageNotice] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && Object.hasOwn(choices, saved)) setChoice(saved);
    } catch {
      setStorageNotice('Saved playlist unavailable. You can still choose a playlist.');
    }
    const sync = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine) setPlayerRequested(false);
    };
    sync();
    window.addEventListener('offline', sync);
    window.addEventListener('online', sync);
    return () => {
      window.removeEventListener('offline', sync);
      window.removeEventListener('online', sync);
    };
  }, []);

  useEffect(() => {
    if (!allowNetwork) setPlayerRequested(false);
  }, [allowNetwork]);

  const choose = (key) => {
    if (key === choice) return;
    setChoice(key);
    setPlayerRequested(false);
    try {
      localStorage.setItem(storageKey, key);
      setStorageNotice('');
    } catch {
      setStorageNotice('This playlist selection will last until the window closes.');
    }
  };

  const id = choices[choice];
  const playerOpen = playerRequested && online && allowNetwork;
  const url = 'https://open.spotify.com/playlist/' + id;
  return (
    <section aria-label="Spotify playlists" className={styles.panel}>
      <header className={styles.header}>
        <strong>Spotify</strong>
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open on Spotify <span aria-hidden="true">↗</span>
        </a>
      </header>
      {!playerOpen ? (
        <div className={styles.library}>
          <div className={styles.hero}>
            <div className={styles.album} aria-hidden="true">♫</div>
            <div>
              <p>Playlist</p>
              <h2>{choice}</h2>
            </div>
          </div>
          <div role="group" aria-label="Choose a playlist" className={styles.choices}>
            {Object.keys(choices).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === choice}
                onClick={() => choose(key)}
              >
                {key[0].toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
          <div className={styles.privacy}>
            <label>
              <input
                type="checkbox"
                aria-label="Allow optional external requests"
                aria-describedby={privacyHint}
                checked={allowNetwork}
                onChange={(event) => setAllowNetwork(event.target.checked)}
              />
              Allow optional external requests
            </label>
            <p id={privacyHint}>This desktop setting applies to all apps. Loading the player connects to Spotify.</p>
            <p role="status">{!online ? 'Offline. Reconnect to load the player.' : storageNotice}</p>
          </div>
          <button
            className={styles.load}
            type="button"
            disabled={!allowNetwork || !online}
            onClick={() => setPlayerRequested(true)}
          >
            Load player
          </button>
        </div>
      ) : (
        <>
          <div className={styles.actions}>
            <button type="button" onClick={() => setPlayerRequested(false)}>Close player</button>
            <button type="button" aria-pressed={compact} onClick={() => setCompact(!compact)}>
              Mini player
            </button>
          </div>
          <div className={compact ? styles.compact : styles.player}>
            <EmbedFrame
              src={choice === 'featured' ? SPOTIFY_EMBED_URL : 'https://open.spotify.com/embed/playlist/' + id}
              title="Spotify playlist embed"
              className={className || 'h-full w-full border-0'}
              containerClassName={containerClassName || 'relative h-full w-full overflow-hidden bg-black'}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              externalUrl={url}
              showExternalLink={false}
              fallbackLabel="Open on Spotify"
              loadingLabel="Loading Spotify player…"
            />
          </div>
        </>
      )}
    </section>
  );
}

export default function SpotifyApp() {
  return <SpotifyEmbed />;
}

export const displaySpotify = () => <SpotifyApp />;
