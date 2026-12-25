import { useSyncExternalStore } from 'react';
import EmbedFrame from '../EmbedFrame';

const playlistId = '37i9dQZEVXcCKlDWFOXnz9';
export const SPOTIFY_EMBED_URL = `https://open.spotify.com/embed/playlist/${playlistId}`;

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
    return (
      <p role="status" className="grid h-full place-items-center bg-black p-4 text-center text-white">
        Offline. Reconnect to load Spotify.
      </p>
    );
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
  return <SpotifyEmbed />;
}

export const displaySpotify = () => <SpotifyApp />;
