'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { readPreference, savePreference } from './preferences';
import Filter from 'bad-words';
import { toPng } from 'html-to-image';
import offlineQuotes from '../../public/quotes/quotes.json';
import PlaylistBuilder from './components/PlaylistBuilder';
import share, { canShare } from '../../utils/share';
import Posterizer from './components/Posterizer';
import copyToClipboard from '../../utils/clipboard';

const CopyIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1z" />
    <path d="M20 5H8a2 2 0 0 0-2 2v16h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 18H8V7h12v16z" />
  </svg>
);

const TwitterIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M22.46 6c-.77.35-1.6.58-2.46.69a4.28 4.28 0 0 0 1.88-2.37 8.59 8.59 0 0 1-2.72 1.05 4.24 4.24 0 0 0-7.24 3.87A12.05 12.05 0 0 1 3 4.79a4.24 4.24 0 0 0 1.32 5.67 4.2 4.2 0 0 1-1.92-.53v.06a4.26 4.26 0 0 0 3.41 4.17 4.24 4.24 0 0 1-1.91.07 4.27 4.27 0 0 0 3.97 2.95A8.53 8.53 0 0 1 2 19.54a12.06 12.06 0 0 0 6.29 1.84c7.55 0 11.68-6.26 11.68-11.68 0-.18-.01-.35-.02-.53A8.34 8.34 0 0 0 22.46 6z" />
  </svg>
);

interface Quote {
  content: string;
  author: string;
  tags: string[];
}

const SAFE_CATEGORIES = [
  'inspirational',
  'life',
  'love',
  'wisdom',
  'technology',
  'humor',
  'general',
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  inspirational: ['inspire', 'dream', 'goal', 'courage', 'success', 'motivation', 'believe', 'achieve'],
  life: ['life', 'living', 'journey', 'experience'],
  love: ['love', 'heart', 'passion'],
  wisdom: ['wisdom', 'knowledge', 'learn', 'education'],
  technology: ['technology', 'science', 'computer'],
  humor: ['laugh', 'funny', 'humor'],
};

const processQuotes = (data: unknown): Quote[] => {
  if (!Array.isArray(data)) return [];
  const filter = new Filter();
  return data
    .filter((q) => typeof (q?.content || q?.quote) === 'string' && (q.content || q.quote).trim())
    .map((q) => {
      const content = q.content || q.quote || '';
      const author = typeof q.author === 'string' && q.author.trim() ? q.author : 'Unknown';
      let tags = Array.isArray(q.tags) ? q.tags.filter((t: unknown) => typeof t === 'string').map((t: string) => t.toLowerCase()) : [];
      if (!tags.length) {
        const lower = content.toLowerCase();
        Object.entries(CATEGORY_KEYWORDS).forEach(([cat, keywords]) => {
          if (keywords.some((k) => lower.includes(k))) tags.push(cat);
        });
      }
      if (!tags.length) tags.push('general');
      return { content, author, tags } as Quote;
    })
    .filter(
      (q) => !filter.isProfane(q.content) && q.tags.some((t) => SAFE_CATEGORIES.includes(t))
    );
};

const keyOf = (q: Quote) => `${q.content}—${q.author}`;

export default function QuoteApp() {
  const [base] = useState(() => processQuotes(offlineQuotes));
  const [quotes, setQuotes] = useState(base);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);
  const [current, setCurrent] = useState<Quote | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [dailyQuote, setDailyQuote] = useState<Quote | null>(null);
  const [posterize, setPosterize] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [playlist, setPlaylist] = useState<number[]>([]);
  const [playOrder, setPlayOrder] = useState<number[]>([]);
  const [playIndex, setPlayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [shuffle, setShuffle] = useState(false);

  useEffect(() => {
    const favorites = readPreference('quote-favorites');
    if (Array.isArray(favorites)) setFavorites(favorites.filter(item => typeof item === 'string'));
    const all = [...base, ...processQuotes(readPreference('custom-quotes'))];
    setQuotes(all);
    const playlist = new URLSearchParams(window.location.search).get('playlist');
    if (playlist) {
      const ids = playlist.split(',').filter(n => /^\d+$/.test(n)).map(Number).filter(i => i < all.length);
      setPlaylist(Array.from(new Set(ids)));
      if (ids.length) setCurrent(all[ids[0]]);
    }
    setReady(true);
    if (!all.length) return;
    const today = new Date().toISOString().slice(0, 10);
    const stored = readPreference('daily-quote') as { date?: string; quote?: unknown } | null;
    const cached = stored?.date === today ? processQuotes([stored.quote])[0] : null;
    const quote = cached ?? all[Math.floor(Math.random() * all.length)];
    setDailyQuote(quote);
    if (!cached) savePreference('daily-quote', { date: today, quote });
  }, [base]);

  const filtered = useMemo(() => {
    const lower = search.toLowerCase();
    const lowerAuthor = authorFilter.toLowerCase();
    return quotes.filter((q) => {
      const matchCategory =
        category === 'favorites'
          ? favorites.includes(keyOf(q))
          : !category || q.tags.includes(category);
      const matchSearch = q.content.toLowerCase().includes(lower);
      const matchAuthor = q.author.toLowerCase().includes(lowerAuthor);
      return matchCategory && matchSearch && matchAuthor;
    });
  }, [quotes, category, search, authorFilter, favorites]);

  useEffect(() => {
    if (!current) {
      setCurrentIndex(0);
      return;
    }
    const idx = filtered.findIndex(
      (q) => q.content === current.content && q.author === current.author,
    );
    if (idx >= 0) setCurrentIndex(idx);
  }, [current, filtered]);

  const changeQuote = () => {
    if (filtered.length === 0) {
      setCurrent(null);
      return;
    }
    setCurrent(filtered[Math.floor(Math.random() * filtered.length)]);
  };

  const nextQuote = useCallback(() => {
    if (!filtered.length) {
      setCurrent(null);
      return;
    }
    const next = (currentIndex + 1) % filtered.length;
    setCurrent(filtered[next]);
  }, [filtered, currentIndex]);

  const prevQuote = useCallback(() => {
    if (!filtered.length) {
      setCurrent(null);
      return;
    }
    const prev = (currentIndex - 1 + filtered.length) % filtered.length;
    setCurrent(filtered[prev]);
  }, [filtered, currentIndex]);

  useEffect(() => {
    if (playing || !ready) return;
    setCurrent(prev => prev && filtered.includes(prev) ? prev : filtered[0] ?? null);
  }, [filtered, playing, ready]);

  useEffect(() => {
    if (!playing || !playOrder.length) return;
    const id = setInterval(() => {
      setPlayIndex((i) => {
        const next = i + 1;
        if (next >= playOrder.length) {
          if (loop) {
            return 0;
          }
          setPlaying(false);
          return i;
        }
        return next;
      });
    }, 5000);
    return () => clearInterval(id);
  }, [playing, playOrder, loop]);

  useEffect(() => {
    if (!playOrder.length) return;
    const idx = playOrder[playIndex];
    if (idx >= 0 && idx < quotes.length) {
      setCurrent(quotes[idx]);
    }
  }, [playIndex, playOrder, quotes]);

  const toggleFavorite = () => {
    if (!current) return;
    const key = keyOf(current);
    const next = favorites.includes(key) ? favorites.filter(f => f !== key) : [...favorites, key];
    setFavorites(next);
    setNotice(savePreference('quote-favorites', next) ? '' : 'Favorites are available only until this window closes.');
  };

  const importQuotes = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImporting(true);
    try {
      const processed = processQuotes(JSON.parse(await file.text()));
      if (!processed.length) {
        setNotice('No usable quotes found. Choose a JSON array with a content field for each quote.');
        return;
      }
      const seen = new Set(quotes.map(keyOf));
      const additions = processed.filter(q => {
        if (seen.has(keyOf(q))) return false;
        seen.add(keyOf(q));
        return true;
      });
      if (!additions.length) {
        setNotice('These quotes are already in your collection.');
        return;
      }
      const next = [...quotes, ...additions];
      setQuotes(next);
      const saved = savePreference('custom-quotes', next.slice(base.length));
      setNotice('Added ' + additions.length + (additions.length === 1 ? ' quote.' : ' quotes.') +
        (saved ? '' : ' Available only until this window closes.'));
    } catch {
      setNotice('Unable to read this file. Choose a JSON array of quotes.');
    } finally {
      setImporting(false);
    }
  };

  const shareCard = () => {
    const node = cardRef.current;
    if (!node || !current) return;
    toPng(node)
      .then((dataUrl) => {
        const link = document.createElement('a');
        link.download = 'quote.png';
        link.href = dataUrl;
        link.click();
      })
      .catch(() => setNotice('Unable to save this image. Try copying the quote.'));
  };

  const shareQuote = () => {
    if (!current) return;
    const text = `"${current.content}" — ${current.author}`;
    share(text);
  };

  const copyQuote = () => {
    if (!current) return;
    const text = `"${current.content}" — ${current.author}`;
    copyToClipboard(text).then(ok => setNotice(ok ? 'Quote copied.' : 'Copy failed. Select the quote to copy it manually.'));
  };

  const tweetQuote = () => {
    if (!current) return;
    const text = `"${current.content}" — ${current.author}`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const startPlaylist = () => {
    if (!playlist.length) return;
    const order = shuffle
      ? [...playlist].sort(() => Math.random() - 0.5)
      : [...playlist];
    setPlayOrder(order);
    setPlayIndex(0);
    const idx = order[0];
    if (idx >= 0 && idx < quotes.length) setCurrent(quotes[idx]);
    setPlaying(true);
  };

  const stopPlaylist = () => setPlaying(false);

  const categories = useMemo(() => {
    const base = Array.from(
      new Set(
        quotes.flatMap((q) => q.tags).filter((t) => SAFE_CATEGORIES.includes(t))
      )
    );
    return ['favorites', ...base];
  }, [quotes]);

  const isFav = current ? favorites.includes(keyOf(current)) : false;

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-start bg-[var(--kali-bg)] text-[var(--color-text)] p-4 overflow-auto">
      {dailyQuote && (
        <div
          className="mb-4 w-full max-w-2xl [overflow-wrap:anywhere] rounded-lg p-4 text-left shadow-lg backdrop-blur kali-panel"
          id="daily-quote"
        >
          <h2 className="mb-1 text-xs tracking-widest uppercase font-semibold">Quote of the day</h2>
          <p className="text-base font-medium italic leading-relaxed daily-quote-text">
            &ldquo;{dailyQuote.content}&rdquo;
          </p>
          <p className="mt-2 text-sm font-semibold uppercase tracking-wide daily-quote-author">
            {dailyQuote.author}
          </p>
        </div>
      )}
      <div className="w-full max-w-2xl flex flex-col items-center [overflow-wrap:anywhere]">
        <div
          role="group"
          aria-label="Browse quotes"
          tabIndex={0}
          className="w-full rounded-2xl focus-visible:outline focus-visible:outline-sky-400"
          onKeyDown={(e) => {
            if (playing || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              e.stopPropagation();
              if (e.key === 'ArrowRight') nextQuote();
              else prevQuote();
            }
          }}
        >
        <div
          ref={cardRef}
          id="quote-card"
          className="group relative w-full overflow-hidden rounded-2xl p-8 text-center shadow-xl backdrop-blur kali-gradient-card"
        >
          {current ? (
            <div key={keyOf(current)} className="animate-quote">
              <span
                className="pointer-events-none absolute -top-6 left-6 text-[96px] font-serif quote-card-glyph"
                aria-hidden="true"
              >
                &ldquo;
              </span>
              <p className="mb-6 text-xl font-medium leading-8 tracking-tight quote-card-content sm:text-2xl sm:leading-9">
                {current.content}
              </p>
              <p className="text-right text-sm font-semibold uppercase tracking-wider quote-card-author">
                {current.author}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
                <p>No quotes found.</p>
                {(search || authorFilter || category) && (
                  <button type="button" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white" onClick={() => {
                    setSearch('');
                    setAuthorFilter('');
                    setCategory('');
                  }}>Clear search and filters</button>
                )}
              </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap justify-center items-center gap-3">
          <button className="rounded-full h-10 w-10 kali-icon-button" onClick={prevQuote} disabled={playing || !filtered.length} aria-label="Previous quote">←</button>
          <span className="text-sm tabular-nums" aria-live="polite">
            {playing ? (playIndex + 1) + ' / ' + playOrder.length : (current ? currentIndex + 1 : 0) + ' / ' + filtered.length}
          </span>
          <button className="rounded-full h-10 w-10 kali-icon-button" onClick={nextQuote} disabled={playing || !filtered.length} aria-label="Next quote">→</button>
          <button className="rounded-full h-10 w-10 kali-icon-button" onClick={copyQuote} disabled={!current} aria-label="Copy quote"><CopyIcon className="w-5 h-5" /></button>
          <button className="rounded-full h-10 w-10 kali-icon-button" onClick={tweetQuote} disabled={!current} aria-label="Tweet quote"><TwitterIcon className="w-5 h-5" /></button>
        </div>
        </div>
        <p role="status" className="mt-2 text-center text-sm">{notice}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <button
            className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button kali-chip-button--accent"
            onClick={changeQuote}
            disabled={playing || !filtered.length}
          >
            New Quote
          </button>
          <button
            className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button"
            onClick={toggleFavorite} disabled={!current}
          >
            {isFav ? 'Unfavorite' : 'Favorite'}
          </button>
          <button
            className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button"
            onClick={shareCard} disabled={!current}
          >
            Share as Card
          </button>
          <button
            className={`px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button ${posterize ? 'kali-chip-button--active' : ''}`}
            onClick={() => setPosterize((p) => !p)}
          >
            {posterize ? 'Close Posterizer' : 'Posterize'}
          </button>
          {canShare() && (
            <button
              className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button"
              onClick={shareQuote} disabled={!current}
            >
              Share
            </button>
          )}
          <label className="cursor-pointer focus-within:ring-2 px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button kali-chip-button--dashed">
            Import
            <input
              type="file"
              accept="application/json"
              className="sr-only"
              aria-label="Import custom quotes"
              disabled={importing || !ready}
              onChange={importQuotes}
            />
          </label>
        </div>
        {posterize && (
          <div className="mt-4 w-full">
            <Posterizer quote={current} />
          </div>
        )}
        <div className="mt-6 flex w-full flex-col gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full rounded-lg px-3 py-2 text-sm shadow kali-input"
            aria-label="Search quotes"
          />
          <input
            value={authorFilter}
            onChange={(e) => setAuthorFilter(e.target.value)}
            placeholder="Author"
            className="w-full rounded-lg px-3 py-2 text-sm shadow kali-input"
            aria-label="Filter by author"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg px-3 py-2 text-sm shadow kali-input"
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        {ready && <PlaylistBuilder quotes={quotes} playlist={playlist} setPlaylist={ids => { setPlaying(false); setPlaylist(ids); }} />}
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button
            className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button"
            onClick={startPlaylist}
            disabled={!playlist.length || playing}
          >
            Play Playlist
          </button>
          <button
            className="px-5 py-2 text-sm font-semibold uppercase tracking-wide transition kali-chip-button"
            onClick={stopPlaylist}
            disabled={!playing}
          >
            Stop
          </button>
          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider kali-toggle-label">
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => setLoop(e.target.checked)}
              className="h-4 w-4 rounded kali-checkbox"
              aria-label="Loop playlist"
            />
            <span>Loop</span>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider kali-toggle-label">
            <input
              type="checkbox"
              checked={shuffle}
              onChange={(e) => setShuffle(e.target.checked)}
              className="h-4 w-4 rounded kali-checkbox"
              aria-label="Shuffle playlist"
            />
            <span>Shuffle</span>
          </label>
        </div>
      </div>
      <style jsx>{`
        .kali-panel {
          background: color-mix(in srgb, var(--kali-surface) 85%, transparent);
          border: 1px solid color-mix(in srgb, var(--kali-border) 70%, transparent);
          color: var(--kali-text);
        }
        .daily-quote-text {
          color: color-mix(in srgb, var(--kali-text) 92%, transparent);
        }
        .daily-quote-author {
          color: color-mix(in srgb, var(--kali-text) 68%, transparent);
        }
        .kali-gradient-card {
          border: 1px solid color-mix(in srgb, var(--kali-border) 55%, transparent);
          background: linear-gradient(
            135deg,
            color-mix(in srgb, var(--kali-blue) 38%, transparent) 0%,
            color-mix(in srgb, var(--kali-blue) 20%, var(--kali-surface)) 42%,
            color-mix(in srgb, var(--kali-control) 70%, transparent) 100%
          );
          color: var(--kali-text);
        }
        .quote-card-glyph {
          color: color-mix(in srgb, var(--color-text) 12%, transparent);
        }
        .quote-card-content {
          color: color-mix(in srgb, var(--color-text) 98%, transparent);
        }
        .quote-card-author {
          color: color-mix(in srgb, var(--color-text) 70%, transparent);
        }
        .kali-icon-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid color-mix(in srgb, var(--color-border) 60%, transparent);
          background: color-mix(in srgb, var(--color-dark) 65%, transparent);
          color: color-mix(in srgb, var(--color-text) 92%, transparent);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-dark) 35%, transparent);
          transition: background 150ms ease, border-color 150ms ease, transform 150ms ease;
        }
        .kali-icon-button:hover {
          background: color-mix(in srgb, var(--color-dark) 78%, transparent);
          border-color: color-mix(in srgb, var(--color-border) 75%, transparent);
        }
        .kali-icon-button:focus-visible {
          outline: 2px solid var(--color-focus-ring);
          outline-offset: 2px;
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-focus-ring) 35%, transparent);
        }
        .kali-icon-button:disabled { opacity: 0.45; }
        @media (prefers-reduced-motion: reduce) { .animate-quote { animation: none !important; } }
        .kali-chip-button {
          border-radius: 9999px;
          border: 1px solid color-mix(in srgb, var(--color-border) 60%, transparent);
          background: color-mix(in srgb, var(--color-surface) 55%, transparent);
          color: color-mix(in srgb, var(--color-text) 92%, transparent);
        }
        .kali-chip-button:hover {
          background: color-mix(in srgb, var(--color-surface) 70%, transparent);
          border-color: color-mix(in srgb, var(--color-border) 75%, transparent);
        }
        .kali-chip-button:focus-visible {
          outline: 2px solid var(--color-focus-ring);
          outline-offset: 2px;
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-focus-ring) 30%, transparent);
        }
        .kali-chip-button:disabled {
          cursor: not-allowed;
          background: color-mix(in srgb, var(--color-surface) 35%, transparent);
          border-color: color-mix(in srgb, var(--color-border) 45%, transparent);
          color: color-mix(in srgb, var(--color-text) 45%, transparent);
        }
        .kali-chip-button--accent {
          background: color-mix(in srgb, var(--color-primary) 35%, var(--color-dark));
          border-color: color-mix(in srgb, var(--color-primary) 70%, var(--color-border));
          color: color-mix(in srgb, var(--color-text) 98%, transparent);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-primary) 35%, transparent);
        }
        .kali-chip-button--accent:hover {
          background: color-mix(in srgb, var(--color-primary) 45%, var(--color-dark));
          border-color: color-mix(in srgb, var(--color-primary) 80%, var(--color-border));
        }
        .kali-chip-button--accent:focus-visible {
          outline-color: var(--color-focus-ring);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-focus-ring) 35%, transparent);
        }
        .kali-chip-button--active {
          background: color-mix(in srgb, var(--color-primary) 28%, var(--color-surface));
          border-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-border));
        }
        .kali-chip-button--dashed {
          border-style: dashed;
          background: color-mix(in srgb, var(--color-surface) 45%, transparent);
        }
        .kali-input {
          border: 1px solid color-mix(in srgb, var(--color-border) 70%, transparent);
          background: color-mix(in srgb, var(--color-surface) 55%, var(--color-bg) 45%);
          color: color-mix(in srgb, var(--color-text) 95%, transparent);
        }
        .kali-input::placeholder {
          color: color-mix(in srgb, var(--color-text) 55%, transparent);
        }
        .kali-input:focus {
          outline: 2px solid color-mix(in srgb, var(--color-focus-ring) 80%, transparent);
          outline-offset: 2px;
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-focus-ring) 35%, transparent);
        }
        .kali-toggle-label {
          color: color-mix(in srgb, var(--color-text) 70%, transparent);
        }
        .kali-checkbox {
          border: 1px solid color-mix(in srgb, var(--color-border) 65%, transparent);
          background: color-mix(in srgb, var(--color-dark) 65%, transparent);
          accent-color: var(--color-control-accent);
        }
        .kali-checkbox:focus-visible {
          outline: 2px solid var(--color-focus-ring);
          outline-offset: 2px;
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-focus-ring) 30%, transparent);
        }
        .animate-quote {
          animation: fadeIn 150ms ease-in-out;
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}

