import Image from 'next/image';
import React, { useEffect, useState } from 'react';
import VideoPlayer from '../components/ui/VideoPlayer';
import { useSettings } from '../hooks/useSettings';
import { uploadsPlaylistIdFromChannelId, type YouTubePlaylistVideo } from '../utils/youtube';

const CHANNEL_ID = 'UCVuVDVmnoVuCS27U5rRsI_g';
const playlistId = uploadsPlaylistIdFromChannelId(CHANNEL_ID);

export async function getStaticProps() {
  const configured = process.env.NEXT_PUBLIC_STATIC_EXPORT !== 'true' &&
    Boolean((process.env.YOUTUBE_API_KEY || process.env.NEXT_PUBLIC_YOUTUBE_API_KEY || '').trim());
  return { props: { configured } };
}

type Video = Pick<YouTubePlaylistVideo, 'videoId' | 'title'>;

export default function VideoGallery({ configured }: { configured: boolean }) {
  const { allowNetwork } = useSettings();
  const enabled = configured && allowNetwork;
  const [videos, setVideos] = useState<Video[]>([]);
  const [query, setQuery] = useState('');
  const [playing, setPlaying] = useState<Video | null>(null);
  const [feed, setFeed] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [local, setLocal] = useState<{ url: string; name: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) {
      setPlaying(null);
      setVideos([]);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setFeed('loading');
    const load = async () => {
      try {
        const res = await fetch(`/api/youtube/playlist-items?playlistId=${playlistId}`, { signal });
        if (!res.ok) throw new Error('Video feed unavailable');
        const { items } = await res.json();
        if (!Array.isArray(items)) throw new Error('Invalid playlist');
        if (signal.aborted) return;
        setVideos(items.filter(item => /^[\w-]{11}$/.test(item?.videoId) && typeof item.title === 'string'));
        setFeed('loaded');
      } catch {
        if (!signal.aborted) setFeed('error');
      }
    };
    void load();
    return () => controller.abort();
  }, [enabled, attempt]);

  useEffect(() => () => {
    if (local) URL.revokeObjectURL(local.url);
  }, [local]);

  const preview = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';
    if (!file.type.startsWith('video/')) {
      setError('Choose a video file to preview.');
      return;
    }
    try {
      const url = URL.createObjectURL(file);
      setLocal({ name: file.name, url });
      setPlaying(null);
      setError('');
    } catch {
      setError('Local video playback is unavailable in this browser.');
    }
  };

  const filtered = videos.filter((video) =>
    video.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <main className="h-dvh overflow-y-auto bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <h1 className="text-2xl font-bold">Video gallery</h1>
        <section className="rounded-lg border border-slate-700 bg-slate-900 p-4">
          <label className="block font-semibold">
            Preview local video
            <input
              type="file"
              aria-label="Preview local video"
              accept="video/*"
              onChange={preview}
              className="mt-2 block w-full max-w-full text-sm file:mr-3 file:cursor-pointer file:rounded file:border-none file:bg-sky-300 file:px-3 file:py-2 file:font-medium file:text-slate-950"
            />
          </label>
          <p className="mt-2 text-sm text-slate-300">Your file stays on this device.</p>
          {error && <p role="alert" className="mt-2 text-amber-300">{error}</p>}
        </section>
        {(local || (enabled && playing)) && (
          <section className="mx-auto max-w-3xl">
            <div className="mb-2 flex items-center justify-between gap-4">
              <h2 className="truncate font-semibold">{local?.name ?? playing?.title}</h2>
              <button
                type="button"
                className="shrink-0 rounded border border-slate-600 px-3 py-1 text-sm hover:bg-slate-800"
                onClick={() => { setLocal(null); setPlaying(null); setError(''); }}
              >Close video</button>
            </div>
            {local ? (
              <VideoPlayer
                key={local.url}
                src={local.url}
                onError={() => setError('This video could not be played. Try another format.')}
                className="overflow-hidden rounded-lg bg-black"
              />
            ) : playing && (
              <iframe
                title={playing.title}
                className="aspect-video w-full rounded-lg"
                src={`https://www.youtube-nocookie.com/embed/${playing.videoId}`}
                sandbox="allow-scripts allow-popups"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="no-referrer"
                allowFullScreen
              />
            )}
          </section>
        )}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Kali Linux channel</h2>
          {!enabled ? (
            <p className="text-slate-300">
              {configured
                ? 'Enable network access in Settings to load channel videos.'
                : 'Channel videos are unavailable in this build.'}
            </p>
          ) : feed === 'loading' ? (
            <p role="status">Loading videos…</p>
          ) : feed === 'error' ? (
            <div role="alert">
              Could not load the channel.{' '}
              <button type="button" className="text-sky-300 underline" onClick={() => setAttempt(n => n + 1)}>
                Retry
              </button>
            </div>
          ) : (
            <>
              <input
                type="search"
                aria-label="Search videos"
                placeholder="Search videos…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-full max-w-md rounded border border-slate-600 bg-slate-900 px-4 py-2"
              />
              {!filtered.length && <p role="status">{videos.length ? 'No matching videos.' : 'No videos available.'}</p>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {filtered.map((video) => (
                  <button
                    key={video.videoId}
                    type="button"
                    className="rounded text-left outline-offset-2 hover:outline hover:outline-sky-400"
                    onClick={() => { setLocal(null); setPlaying(video); setError(''); }}
                  >
                    <Image
                      src={`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`}
                      alt=""
                      width={480}
                      height={360}
                      sizes="(max-width: 768px) 100vw, 480px"
                      className="w-full rounded"
                    />
                    <p className="mt-2 text-sm">{video.title}</p>
                  </button>
                ))}
              </div>
            </>
          )}
          <a
            href={`https://www.youtube.com/channel/${CHANNEL_ID}`}
            className="inline-block text-sky-300 underline"
            rel="noopener noreferrer"
            target="_blank"
          >Open channel on YouTube</a>
        </section>
      </div>
    </main>
  );
}
