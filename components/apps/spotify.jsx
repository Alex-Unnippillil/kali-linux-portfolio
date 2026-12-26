import { useRef, useState, useSyncExternalStore } from 'react';
import EmbedFrame from '../EmbedFrame';

const playlistId = '37i9dQZEVXcCKlDWFOXnz9';
export const SPOTIFY_EMBED_URL = `https://open.spotify.com/embed/playlist/${playlistId}`;
const playlistUrl = 'https://open.spotify.com/playlist/' + playlistId;

function OfflinePlaylist() {
  const field = useRef(null);
  const [message, setMessage] = useState('');
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(playlistUrl);
      setMessage('Playlist link copied.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage('Link selected. Use the copy command in your browser.');
    }
  }
  return (
    <section className="flex min-h-full flex-col items-center justify-center gap-3 bg-zinc-950 p-4 text-center text-white">
      <h2 className="text-xl font-semibold">Alex’s Spotify playlist</h2>
      <p role="status">Offline. Reconnect to load Spotify.</p>
      <input ref={field} className="min-h-11 w-full max-w-sm select-text rounded-lg bg-zinc-800 px-3 text-sm"
        readOnly value={playlistUrl} aria-label="Playlist URL" onClick={event => event.target.select()} />
      <button type="button" className="min-h-11 rounded-full bg-green-400 px-5 font-semibold text-zinc-950"
        onClick={copyLink}>Copy playlist link</button>
      <span aria-live="polite" className="text-sm text-green-200">{message}</span>
    </section>
  );
}

function subscribeToConnection(onChange) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export function SpotifyEmbed({ className = '', containerClassName = '' }) {
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  if (!online) {
    return <OfflinePlaylist />;
  }

  return (
    <EmbedFrame
      src={SPOTIFY_EMBED_URL}
      title="Spotify playlist embed"
      className={className || 'h-full w-full border-0'}
      containerClassName={containerClassName || 'relative h-full w-full overflow-hidden bg-black'}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      loading="eager"
      externalUrl={`https://open.spotify.com/playlist/${playlistId}`}
      showExternalLink={false}
      fallbackLabel="Open on Spotify"
      loadingLabel="Loading Spotify player…"
    />
  );
}

export default function SpotifyApp() {
  const [attempt, setAttempt] = useState(0);
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  return (
    <div className="flex h-full flex-col overflow-auto bg-black text-white">
      <div className="min-h-36 flex-1">
        <SpotifyEmbed key={attempt} />
      </div>
      {online && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-zinc-950 px-3 py-2 text-xs">
          <button type="button" className="rounded-full border border-white/30 px-3 py-2 hover:bg-white/10"
            onClick={() => setAttempt((value) => value + 1)}>Retry player</button>
          <a className="rounded-full px-2 py-2 font-medium text-green-300 hover:underline"
            href={`https://open.spotify.com/playlist/${playlistId}`} target="_blank" rel="noopener noreferrer">
            Open on Spotify <span aria-hidden="true">↗</span>
          </a>
        </div>
      )}
    </div>
  );
}

export const displaySpotify = () => <SpotifyApp />;
