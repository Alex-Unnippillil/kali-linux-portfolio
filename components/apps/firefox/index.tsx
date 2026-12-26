import React, { FormEvent, useCallback, useMemo, useRef, useState } from 'react';
import EmbedFrame from '../../EmbedFrame';
import { FirefoxSimulationView, SIMULATIONS, toSimulationKey } from './simulations';

const DEFAULT_URL = 'https://www.kali.org/docs/';
const STORAGE_KEY = 'firefox:last-url';
const START_URL_KEY = 'firefox:start-url';

const BOOKMARKS = [
  { label: 'OffSec', url: 'https://www.offsec.com/?utm_source=kali&utm_medium=os&utm_campaign=firefox' },
  { label: 'Kali Linux', url: 'https://www.kali.org/' },
  { label: 'Kali Tools', url: 'https://www.kali.org/tools/' },
  { label: 'Kali Docs', url: 'https://www.kali.org/docs/' },
  { label: 'Kali Forums', url: 'https://forums.kali.org/' },
  { label: 'Kali NetHunter', url: 'https://www.kali.org/get-kali/#kali-platforms' },
  { label: 'Exploit-DB', url: 'https://www.exploit-db.com/' },
  { label: 'GoogleHackingDB', url: 'https://www.exploit-db.com/google-hacking-database' },
];

const normaliseUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return DEFAULT_URL;
  }
  try {
    const hasProtocol = /^(https?:)?\/\//i.test(trimmed);
    if (hasProtocol) {
      const url = new URL(trimmed, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.toString();
      }
      return DEFAULT_URL;
    }
    const candidate = new URL(`https://${trimmed}`);
    return candidate.toString();
  } catch {
    return DEFAULT_URL;
  }
};

const getSimulation = (value: string) => {
  const key = toSimulationKey(value);
  if (!key) {
    return null;
  }
  return SIMULATIONS[key] ?? null;
};

function BookmarkIcon({ label }: { label: string }) {
  const initials = label.split(/(?=[A-Z])/).map((part) => part[0]).join('').slice(0, 2);
  return (
    <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded bg-sky-900 font-mono text-[10px] font-bold text-sky-100">
      {initials}
    </span>
  );
}

const FIREFOX_ALLOWED_ORIGINS = [
  'https://www.kali.org',
  'https://www.offsec.com',
  'https://www.exploit-db.com',
  'https://forums.kali.org',
  'https://developer.mozilla.org',
  'https://en.wikipedia.org',
  'https://www.google.com',
  'https://example.com',
];

const Firefox: React.FC = () => {
  const initialUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return DEFAULT_URL;
    }
    try {
      const start = sessionStorage.getItem(START_URL_KEY);
      if (start) {
        sessionStorage.removeItem(START_URL_KEY);
        const url = normaliseUrl(start);
        localStorage.setItem(STORAGE_KEY, url);
        return url;
      }
      const last = localStorage.getItem(STORAGE_KEY);
      return last ? normaliseUrl(last) : DEFAULT_URL;
    } catch {
      return DEFAULT_URL;
    }
  }, []);

  const [address, setAddress] = useState(initialUrl);
  const [inputValue, setInputValue] = useState(initialUrl);
  const [simulation, setSimulation] = useState(() => getSimulation(initialUrl));
  const [isLoading, setIsLoading] = useState(() => !getSimulation(initialUrl));
  const inputRef = useRef<HTMLInputElement>(null);

  // Only keep addresses submitted in this window. Embedded pages stay sandboxed.
  const [back, setBack] = useState<string[]>([]);
  const [forward, setForward] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const blocked = useCallback(() => {
    setIsLoading(false);
    setUnavailable(true);
  }, []);

  const updateAddress = (value: string, action: 'go' | 'back' | 'forward' = 'go', steps = 1) => {
    const url = normaliseUrl(value);
    setUnavailable(false);
    if (url === address) {
      // A repeated Go should reload the frame so that onLoad can finish again.
      setRevision((current) => current + 1);
    } else if (action === 'back') {
      setBack(back.slice(0, -steps));
      setForward([...forward, address, ...back.slice(back.length - steps + 1).reverse()]);
    } else {
      setBack([...back.slice(-29), address]);
      setForward(action === 'forward' ? forward.slice(0, -1) : []);
    }
    setAddress(url);
    setInputValue(url);
    const nextSimulation = getSimulation(url);
    setSimulation(nextSimulation);
    setIsLoading(!nextSimulation);
    try {
      localStorage.setItem(STORAGE_KEY, url);
    } catch {
      /* ignore persistence errors */
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateAddress(inputValue);
  };

  const returnLocal = () => {
    // Rewind the existing stack instead of appending another copy of the article.
    const skipped = [...back].reverse().findIndex(url => Boolean(getSimulation(url)));
    if (skipped >= 0) updateAddress(back[back.length - skipped - 1], 'back', skipped + 1);
    else updateAddress(DEFAULT_URL);
  };

  const handleQuickFill = (url: string) => {
    setInputValue(url);
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--kali-surface)] text-[color:var(--kali-text)]"
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
          event.preventDefault();
          inputRef.current?.focus();
          inputRef.current?.select();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 border-b border-[color:var(--kali-border)] bg-[var(--kali-overlay)] px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <label htmlFor="firefox-address" className="sr-only">
          Address
        </label>
        <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-1">
          <div className="flex min-w-0 items-center gap-3 rounded-md border border-[color:var(--kali-border)] bg-[var(--kali-control-surface)] px-3 py-2 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--kali-text)_12%,transparent)] focus-within:border-[color:var(--color-primary)] focus-within:ring-1 focus-within:ring-[color:var(--color-primary)]">
            <input
              id="firefox-address"
              ref={inputRef}
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              placeholder="Enter a URL"
              aria-label="Address bar"
              className="min-w-0 flex-1 bg-transparent text-sm text-[color:var(--kali-text)] placeholder:text-[color:color-mix(in_srgb,var(--kali-text)_60%,transparent)] focus:outline-none"
            />
            <div className="flex items-center" aria-live="polite">
              {isLoading ? (
                <span
                  className="flex h-5 w-5 items-center justify-center"
                  role="status"
                  aria-label="Loading address"
                >
                  <span className="h-4 w-4 animate-spin rounded-full border border-[color:var(--color-primary)] border-t-transparent" />
                </span>
              ) : (
                <span className="text-xs font-medium text-[color:var(--kali-text)]">Ready</span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-[color:color-mix(in_srgb,var(--kali-text)_86%,var(--kali-bg))] sm:justify-start">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button type="button" aria-label="Go back" title="Go back" disabled={!back.length}
                className="h-8 w-8 shrink-0 rounded-md text-lg hover:bg-white/10 disabled:opacity-40"
                onClick={() => updateAddress(back[back.length - 1], 'back')}>←</button>
              <button type="button" aria-label="Go forward" title="Go forward" disabled={!forward.length}
                className="h-8 w-8 shrink-0 rounded-md text-lg hover:bg-white/10 disabled:opacity-40"
                onClick={() => updateAddress(forward[forward.length - 1], 'forward')}>→</button>
              {BOOKMARKS.slice(0, 5).map((bookmark) => (
                <button
                  key={`quick-${bookmark.url}`}
                  type="button"
                  onClick={() => handleQuickFill(bookmark.url)}
                  className="rounded-md border border-transparent bg-[var(--kali-overlay)] p-1 transition hover:border-[color:var(--color-primary)] hover:bg-[color-mix(in_srgb,var(--kali-overlay)_85%,var(--kali-bg))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-primary)]"
                  title={bookmark.label}
                  aria-label={`Fill address with ${bookmark.label}`}
                >
                  <BookmarkIcon label={bookmark.label} />
                </button>
              ))}
            </div>
            <kbd className="hidden rounded border border-[color:var(--kali-border)] bg-[var(--kali-overlay)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_94%,var(--kali-bg))] sm:block">
              Ctrl/⌘ + L
            </kbd>
          </div>
        </div>
        <button
          type="submit"
          className="h-10 rounded-md bg-[color:var(--color-primary)] px-4 text-sm font-semibold text-[color:var(--color-inverse)] shadow-[0_12px_32px_-12px_var(--kali-blue-glow)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-primary)]"
        >
          Go
        </button>
      </form>
      <nav className="border-b border-[color:var(--kali-border)] bg-[var(--kali-overlay)] px-2 py-2 text-xs sm:px-4" aria-label="Pinned sites">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {BOOKMARKS.map((bookmark) => {
            const normalizedBookmark = normaliseUrl(bookmark.url);
            const isActive = address === normalizedBookmark;
            return (
              <button
                key={bookmark.url}
                type="button"
                onClick={() => updateAddress(bookmark.url)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-2 font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-primary)] ${
                  isActive
                    ? 'bg-[color:var(--color-primary)] text-[color:var(--color-inverse)] shadow-[inset_0_1px_0_color-mix(in_srgb,var(--kali-text)_16%,transparent)] hover:brightness-110'
                    : 'bg-[var(--kali-overlay)] text-[color:color-mix(in_srgb,var(--kali-text)_88%,var(--kali-bg))] hover:bg-[color-mix(in_srgb,var(--kali-overlay)_85%,var(--kali-bg))]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {bookmark.label}
              </button>
            );
          })}
        </div>
      </nav>
      <div className="relative min-h-64 flex-1 bg-[var(--kali-bg)]">
        {!simulation && (
          <aside className="pointer-events-auto absolute left-3 right-3 top-3 z-10 max-h-[calc(100%-1.5rem)] max-w-sm overflow-auto rounded-lg border border-[color:color-mix(in_srgb,var(--color-primary)_70%,transparent)] bg-[color-mix(in_srgb,var(--kali-bg)_94%,transparent)] p-4 text-xs text-[color:color-mix(in_srgb,var(--kali-text)_92%,var(--kali-bg))] shadow-[0_24px_60px_-24px_var(--kali-blue-glow)] backdrop-blur">
            <h2 className="text-sm font-semibold text-[color:var(--kali-text)]">
              {unavailable ? 'Live preview unavailable' : 'Sandboxed live preview'}
            </h2>
            <button type="button" onClick={returnLocal} className="mt-2 min-h-10 rounded-md bg-sky-800 px-3 text-sm font-medium text-white hover:bg-sky-700">
              {back.some(url => getSimulation(url)) ? 'Return to last local article' : 'Open local documentation'}
            </button>
            <p className="mt-2 text-[color:color-mix(in_srgb,var(--kali-text)_88%,var(--kali-bg))]">
              This window loads external sites inside a sandboxed iframe for safety. Some sites may block embedding. Use the
              quick links below to open them directly in a new tab.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {BOOKMARKS.map((bookmark) => (
                <a
                  key={`fallback-${bookmark.url}`}
                  href={bookmark.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded border border-[color:var(--kali-border)] bg-[color-mix(in_srgb,var(--kali-overlay)_90%,var(--kali-bg))] px-2 py-1 text-[color:color-mix(in_srgb,var(--kali-text)_92%,var(--kali-bg))] transition hover:border-[color:var(--color-primary)] hover:text-[color:var(--kali-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-primary)]"
                >
                  <BookmarkIcon label={bookmark.label} />
                  <span>{bookmark.label}</span>
                </a>
              ))}
            </div>
          </aside>
        )}
        {simulation ? (
          <FirefoxSimulationView simulation={simulation} />
        ) : (
          <EmbedFrame
            key={`${address}:${revision}`}
            title="Firefox"
            src={address}
            className="h-full w-full border-0"
            containerClassName="relative h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowedOrigins={FIREFOX_ALLOWED_ORIGINS}
            loadingLabel="Loading site preview…"
            onLoad={() => setIsLoading(false)}
            onError={blocked}
            onBlocked={blocked}
          />
        )}
      </div>
    </div>
  );
};

export const displayFirefox = () => <Firefox />;

export default Firefox;
