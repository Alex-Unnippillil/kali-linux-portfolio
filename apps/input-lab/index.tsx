'use client';

import React, { useEffect, useRef, useState } from 'react';
import { z } from '../../lib/schema.js';

const SAVE_KEY = 'input-lab:text';
const MAX_LOG_ENTRIES = 250;

type EventEntry = {
  time: string;
  type: string;
  [key: string]: unknown;
};

const schema = z.object({
  text: z.string().min(1, 'Text is required'),
});

function saveText(value: string) {
  try {
    window.localStorage.setItem(SAVE_KEY, value);
    return true;
  } catch {
    return false;
  }
}

export default function InputLab() {
  const [text, setText] = useState('');
  const pending = useRef<string | null>(null);
  const [storageMessage, setStorageMessage] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [eventLog, setEventLog] = useState<EventEntry[]>([]);
  const [isLoggingPaused, setIsLoggingPaused] = useState(false);
  const [eventFilter, setEventFilter] = useState('all');

  const hasTyped = text.length > 0;
  const derivedStatus =
    storageMessage || status || (hasTyped ? 'Validating…' : 'Waiting for input to validate.');
  const invalid = derivedStatus.startsWith('Error');
  const saved = derivedStatus === 'Saved';
  const eventTypes = Array.from(new Set(eventLog.map((event) => event.type)));
  // Keep the selected type in the picker if its last event ages out of the log.
  if (eventFilter !== 'all' && !eventTypes.includes(eventFilter)) eventTypes.push(eventFilter);
  const visibleEvents =
    eventFilter === 'all'
      ? eventLog
      : eventLog.filter((event) => event.type === eventFilter);
  const compositionEvents = eventLog.filter((event) =>
    event.type.startsWith('composition'),
  ).length;
  const caretEvents = eventLog.filter((event) => event.type === 'caret').length;
  const keyboardEvents = eventLog.filter((event) => event.type === 'keydown').length;
  const latestEvent = visibleEvents[visibleEvents.length - 1];

  const logEvent = (type: string, details: Record<string, unknown> = {}) => {
    if (isLoggingPaused) return;

    setEventLog((prev) => [
      ...prev.slice(-(MAX_LOG_ENTRIES - 1)),
      { time: new Date().toISOString(), type, ...details },
    ]);
  };

  const handleCaret = (
    e: React.SyntheticEvent<HTMLInputElement, Event>,
    extra: Record<string, unknown> = {},
  ) => {
    const { selectionStart, selectionEnd } = e.currentTarget;
    logEvent('caret', { start: selectionStart, end: selectionEnd, ...extra });
  };

  const exportLog = () => {
    const blob = new Blob([JSON.stringify(visibleEvents, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'input-lab-log.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearSaved = () => {
    try {
      window.localStorage.removeItem(SAVE_KEY);
      pending.current = null;
      setStorageMessage('');
      setStatus('');
      setText('');
    } catch {
      setStorageMessage('Could not remove the saved text. Check browser storage permissions.');
    }
  };

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SAVE_KEY);
      if (stored) {
        setText(stored);
        setStatus('Saved');
      }
    } catch {
      setStorageMessage('Storage unavailable. You can still try the field and export events.');
    }
    // A window can close during the debounce. Never write back an untouched
    // snapshot on close, since another tab may have saved newer text.
    const flush = () => {
      if (pending.current && saveText(pending.current)) pending.current = null;
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const result = schema.safeParse({ text });
      if (!result.success) {
        const msg = result.error.issues[0].message;
        setError(msg);
        setStatus(`Error: ${msg}`);
        return;
      }
      setError('');
      if (pending.current !== null && !saveText(text)) {
        setStorageMessage('Could not save. Your edit is still in this window.');
        return;
      }
      pending.current = null;
      setStorageMessage('');
      setStatus('Saved');
    }, 500);
    return () => window.clearTimeout(handle);
  }, [text]);

  const isExportDisabled = visibleEvents.length === 0;

  const statusTone = invalid || storageMessage
    ? 'border-[color:color-mix(in_srgb,var(--kali-blue),#ff4d6d_55%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,rgba(255,77,109,0.22))] text-[color:var(--kali-text)]'
    : saved
    ? 'border-[color:var(--kali-terminal-green)] bg-[color:color-mix(in_srgb,var(--kali-terminal-green),transparent_82%)] text-[color:var(--kali-terminal-text)]'
    : 'border-[color:var(--kali-blue)] bg-[color:color-mix(in_srgb,var(--kali-blue),transparent_86%)] text-[color:var(--kali-text)] motion-safe:animate-pulse motion-reduce:animate-none';

  return (
    <div className="h-full overflow-auto bg-kali-background p-4 text-kali-text [&_button]:min-h-9 [&_select]:min-h-9">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-kali-surface/90 p-5 text-[color:var(--kali-text)] shadow-kali-panel backdrop-blur-xl">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(140%_120%_at_50%_-30%,rgba(80,157,255,0.38),rgba(25,48,108,0.16)_45%,transparent)]" />
          <h1 className="text-3xl font-semibold text-kali-control">Input Lab</h1>
          <p className="mt-3 text-sm text-[color:color-mix(in_srgb,var(--kali-text)_80%,transparent)]">
            Type sample text to compare keyboard, composition and caret events.
            The field saves locally. Only the latest {MAX_LOG_ENTRIES} events appear in this window.
            Use sample data and keep personal details out of the log.
          </p>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold">How to read caret events</summary>
            <dl className="mt-3 grid gap-4 text-xs text-[color:color-mix(in_srgb,var(--kali-text)_82%,transparent)] sm:grid-cols-3">
              <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--kali-panel-border),transparent_30%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] p-4 backdrop-blur">
                <dt className="font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_94%,transparent)]">
                  caret.start
                </dt>
                <dd className="mt-1">
                  Selection anchor (cursor) position when the event fired.
                </dd>
              </div>
              <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--kali-panel-border),transparent_30%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] p-4 backdrop-blur">
                <dt className="font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_94%,transparent)]">
                  caret.end
                </dt>
                <dd className="mt-1">
                  Selection focus position; differs from start when text is highlighted.
                </dd>
              </div>
              <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--kali-panel-border),transparent_30%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] p-4 backdrop-blur">
                <dt className="font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_94%,transparent)]">
                  caret.extra
                </dt>
                <dd className="mt-1">
                  Additional metadata such as the trigger key or composition data.
                </dd>
              </div>
            </dl>
          </details>
        </section>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr))]">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/10 bg-kali-surface/80 p-6 text-[color:var(--kali-text)] shadow-kali-panel backdrop-blur"
          >
            <div className="flex flex-col gap-2">
              <label
                htmlFor="input-lab-text"
                className="text-sm font-medium tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_92%,transparent)]"
                id="input-lab-text-label"
              >
                <span className="sr-only">Text</span>
                <span aria-hidden="true">Sample text</span>
              </label>
              <input
                id="input-lab-text"
                type="text"
                value={text}
                onChange={(e) => {
                  const next = e.currentTarget.value;
                  pending.current = next || null;
                  setError('');
                  setStatus('');
                  setStorageMessage('');
                  setText(next);
                }}
                onCompositionStart={(e) =>
                  logEvent('compositionstart', { data: e.data })
                }
                onCompositionUpdate={(e) =>
                  logEvent('compositionupdate', { data: e.data })
                }
                onCompositionEnd={(e) =>
                  logEvent('compositionend', { data: e.data })
                }
                onSelect={handleCaret}
                onKeyDown={(e) =>
                  logEvent('keydown', {
                    key: e.key,
                    ctrl: e.ctrlKey,
                    alt: e.altKey,
                    shift: e.shiftKey,
                    meta: e.metaKey,
                  })
                }
                onKeyUp={(e) => {
                  if (
                    [
                      'ArrowLeft',
                      'ArrowRight',
                      'ArrowUp',
                      'ArrowDown',
                      'Home',
                      'End',
                    ].includes(e.key)
                  ) {
                    handleCaret(e);
                  }
                }}
                onClick={handleCaret}
                className="w-full rounded-lg border border-[color:color-mix(in_srgb,var(--kali-panel-border),transparent_25%)] bg-kali-background/80 px-3 py-2 text-base text-[color:var(--kali-text)] placeholder:text-[color:color-mix(in_srgb,var(--kali-text)_55%,transparent)] focus:border-kali-control focus:outline-none focus:ring-2 focus:ring-kali-control/40"
                aria-label="Text"
                placeholder="Type here or move the caret"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'input-lab-error' : undefined}
              />
              {error && (
                <p id="input-lab-error" className="text-sm text-[color:color-mix(in_srgb,var(--kali-blue),#ff4d6d_55%)]">
                  {error}
                </p>
              )}
            </div>
            <div role="status" aria-live="polite">
              <div
                className={`rounded-xl border-l-4 px-4 py-3 text-sm transition-colors duration-300 ${statusTone}`}
              >
                <p className="font-semibold uppercase tracking-wide">
                  {storageMessage ? 'Browser storage' : invalid ? 'Validation' : saved ? 'Local copy' : 'Checking input'}
                </p>
                <p className="mt-1 text-xs text-[color:color-mix(in_srgb,var(--kali-text)_88%,transparent)]">
                  {derivedStatus}
                </p>
              </div>
            </div>
            <button type="button" onClick={clearSaved}
              className="self-start rounded-lg border border-white/20 bg-kali-panel px-3 py-2 text-sm font-medium hover:border-kali-control focus-visible:outline-kali-control">
              Clear saved text
            </button>
            <p className="text-sm leading-relaxed text-kali-text">
              Validation checks for a nonempty value. Saved text keeps its original characters.
              Clearing the field leaves the last valid copy in place. Use Clear saved text to remove it
              and Clear log to discard the events.
            </p>
          </form>
          <section className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-kali-background/70 p-6 text-[color:var(--kali-text)] shadow-inner shadow-black/40 backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[color:color-mix(in_srgb,var(--kali-text)_88%,transparent)]">
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Event log
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsLoggingPaused((prev) => !prev)}
                  className="rounded-lg border border-white/10 bg-kali-panel px-3 py-1 text-sm font-medium text-[color:var(--kali-text)] transition hover:border-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-kali-control/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-bg)]"
                  aria-pressed={isLoggingPaused}
                >
                  {isLoggingPaused ? 'Resume logging' : 'Pause logging'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEventLog([]);
                    setEventFilter('all');
                  }}
                  className="rounded-lg border border-white/10 bg-kali-panel px-3 py-1 text-sm font-medium text-[color:var(--kali-text)] transition hover:border-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-kali-control/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={eventLog.length === 0}
                >
                  Clear log
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isExportDisabled) {
                      exportLog();
                    }
                  }}
                  className="rounded-lg border border-white/10 bg-kali-control px-3 py-1 text-sm font-medium text-black transition focus:outline-none focus-visible:ring-2 focus-visible:ring-kali-control/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                  title="Download only the events shown below"
                  disabled={isExportDisabled}
                >
                  Export JSON
                </button>
              </div>
            </div>

            <div className="mt-3 grid gap-2 text-xs text-[color:color-mix(in_srgb,var(--kali-text)_88%,transparent)] sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-kali-surface/70 px-3 py-2">
                Total events: <span className="font-semibold text-kali-control">{eventLog.length}</span>
              </div>
              <div className="rounded-lg border border-white/10 bg-kali-surface/70 px-3 py-2">
                Composition / Caret / Keydown: <span className="font-semibold text-kali-control">{compositionEvents} / {caretEvents} / {keyboardEvents}</span>
              </div>
              <div className="rounded-lg border border-white/10 bg-kali-surface/70 px-3 py-2 sm:col-span-2">
                Last event: <span className="font-semibold text-kali-control">{latestEvent ? `${latestEvent.type} @ ${new Date(latestEvent.time).toLocaleTimeString()}` : 'No events yet'}</span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="input-lab-event-filter" className="font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--kali-text)_82%,transparent)]">
                Filter events
              </label>
              <select
                id="input-lab-event-filter"
                value={eventFilter}
                onChange={(event) => setEventFilter(event.target.value)}
                className="rounded-lg border border-white/10 bg-kali-panel px-2 py-1 text-sm text-[color:var(--kali-text)] focus:border-kali-control focus:outline-none focus:ring-2 focus:ring-kali-control/40"
              >
                <option value="all">All events</option>
                {eventTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <span className="tabular-nums">{visibleEvents.length} of {eventLog.length} shown</span>
              {eventFilter !== 'all' && (
                <button type="button" onClick={() => setEventFilter('all')} className="rounded-lg bg-kali-panel px-3 text-kali-text underline">
                  Show all events
                </button>
              )}
            </div>
            {isLoggingPaused && (
              <p className="mt-2 rounded-lg bg-amber-300/10 px-3 py-2 text-sm text-amber-200" aria-live="polite">
                Event list frozen. You can keep typing. Resume logging to record new events.
              </p>
            )}
            <p className="mt-2 text-xs">The log keeps the last {MAX_LOG_ENTRIES} events. Export includes only visible entries.</p>
            <pre className="mt-4 max-h-64 flex-1 overflow-y-auto rounded-lg border border-[color:color-mix(in_srgb,var(--kali-terminal-green),transparent_80%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_82%,var(--kali-terminal-green)_12%)] p-4 text-xs text-[color:var(--kali-terminal-text)] shadow-inner shadow-black/40">
              <code className="block whitespace-pre-wrap [overflow-wrap:anywhere] font-mono text-[color:var(--kali-terminal-green)]">
                {isExportDisabled && eventFilter !== 'all'
                  ? 'No matching events. Choose another event type.'
                  : isExportDisabled
                    ? 'Interact with the input field to begin logging events.'
                    : JSON.stringify(visibleEvents, null, 2)}
              </code>
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
