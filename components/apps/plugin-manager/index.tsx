'use client';
import lab from '../Simulation.module.css';
import { useEffect, useRef, useState } from 'react';
import demo from '../../../plugins/catalog/demo.json';

interface PluginInfo {
  id: string;
  file: string;
  sandbox: 'worker' | 'iframe';
  size: number;
  description?: string;
}

interface PluginManifest {
  id: string;
  sandbox: 'worker' | 'iframe';
  code: string;
}

const builtIn: PluginManifest = { ...demo, sandbox: 'worker' };
const offline: PluginInfo[] = [{
  id: demo.id, file: 'demo.json', sandbox: 'worker',
  size: new Blob([JSON.stringify(demo)]).size, description: demo.description,
}];
const staticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true';

interface LastRun {
  id: string;
  output: string[];
  timestamp: string;
  error: boolean;
}

const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / 1024 ** exponent;
  return `${value < 10 && exponent > 0 ? value.toFixed(1) : Math.round(value)} ${units[exponent]}`;
};

const formatTimestamp = (timestamp: string) => {
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return timestamp;
  }
};

type FilterOption = 'all' | 'installed' | 'available';
type SortOption = 'alpha' | 'size';

export default function PluginManager() {
  const [plugins, setPlugins] = useState<PluginInfo[]>(offline);
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const cancelRun = useRef<(() => void) | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState<Record<string, PluginManifest>>(
    (): Record<string, PluginManifest> => {
      if (typeof window !== 'undefined') {
        try {
          const saved = JSON.parse(localStorage.getItem('installedPlugins') || '{}');
          // Only recognize reviewed packages. Never execute code read from browser storage.
          return saved?.demo?.id === 'demo' ? { demo: builtIn } : {};
        } catch {
          return {};
        }
      }
      return {};
    }
  );

  const [failedRun, setFailedRun] = useState<LastRun | null>(null);
  const [lastRun, setLastRun] = useState<LastRun | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = JSON.parse(localStorage.getItem('lastPluginRun') || 'null');
        if (!raw || typeof raw.id !== 'string') return null;
        const normalized: LastRun = {
          id: raw.id,
          output: Array.isArray(raw.output) ? raw.output : [],
          timestamp:
            typeof raw.timestamp === 'string'
              ? raw.timestamp
              : new Date().toISOString(),
          error: Boolean(raw.error),
        };
        if (typeof raw.timestamp !== 'string') {
          try {
            localStorage.setItem('lastPluginRun', JSON.stringify(normalized));
          } catch {
            /* ignore */
          }
        }
        return normalized;
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    let active = true;
    if (!staticExport) {
      fetch('/api/plugins')
        .then((res) => res.json())
        .then((list) => {
          if (!active || !Array.isArray(list)) return;
          const known = list.filter((item) => item?.id === demo.id && item.file === 'demo.json');
          if (known.length) setPlugins(known);
        })
        .catch(() => { if (active) setMessage('Using the bundled catalog.'); });
    }
    return () => {
      active = false;
      cancelRun.current?.();
    };
  }, []);

  const install = async (plugin: PluginInfo) => {
    if (installing) return;
    setInstalling(true);
    let notice = '';
    if (!staticExport) {
      try {
        const res = await fetch(`/api/plugins/${plugin.file}`);
        const manifest = await res.json();
        if (manifest?.id !== builtIn.id || manifest?.code !== builtIn.code || manifest?.sandbox !== builtIn.sandbox) {
          notice = 'Using the reviewed, bundled version.';
        }
      } catch {
        notice = 'Installed from the bundled catalog.';
      }
    }
    const updated = { ...installed, [plugin.id]: builtIn };
    setInstalled(updated);
    try {
      localStorage.setItem('installedPlugins', JSON.stringify(updated));
    } catch {
      notice = 'Installed for this session only. Browser storage is unavailable.';
    }
    setMessage(notice);
    setInstalling(false);
  };

  const uninstall = (pluginId: string) => {
    const shouldUninstall = window.confirm(
      `Uninstall ${pluginId}? This removes it from your installed list.`
    );
    if (!shouldUninstall) return;

    cancelRun.current?.();
    setRunning(false);
    const updated = { ...installed };
    delete updated[pluginId];
    setInstalled(updated);

    try {
      localStorage.setItem('installedPlugins', JSON.stringify(updated));
    } catch {
      /* ignore */
    }

    if (failedRun?.id === pluginId) setFailedRun(null);
    if (lastRun?.id === pluginId) {
      setLastRun(null);
      try {
        localStorage.removeItem('lastPluginRun');
      } catch {
        /* ignore */
      }
    }
  };

  const run = (plugin: PluginInfo) => {
    if (!installed[plugin.id] || running || plugin.id !== demo.id) return;
    setMessage('');
    setFailedRun(null);
    const finalize = (value: string, error = false) => {
      cancelRun.current?.();
      setRunning(false);
      const result = { id: plugin.id, output: [value], timestamp: new Date().toISOString(), error };
      if (error) {
        setFailedRun(result);
        return;
      }
      setLastRun(result);
      try {
        localStorage.setItem('lastPluginRun', JSON.stringify(result));
      } catch {
        setMessage('Run complete. The result is only available in this window.');
      }
    };

    // Use the reviewed, same-origin worker. A 10 ms deadline could kill the
    // previous worker before startup, and blob workers are blocked by the CSP.
    try {
      const worker = new Worker('/workers/catalog-demo.js');
      setRunning(true);
      const timer = setTimeout(() => finalize('No response from the demo worker.', true), 5000);
      cancelRun.current = () => {
        clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        cancelRun.current = null;
      };
      worker.onmessage = (event) => finalize(String(event.data));
      worker.onerror = () => finalize('The demo worker could not start.', true);
    } catch {
      finalize('This browser does not support the demo worker.', true);
    }
  };

  const exportCsv = () => {
    if (!lastRun) return;
    const csv = ['result', ...lastRun.output.map((line) => JSON.stringify(line))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lastRun.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [filter, setFilter] = useState<FilterOption>('all');
  const [sortBy, setSortBy] = useState<SortOption>('alpha');

  const filteredPlugins = plugins
    .filter((plugin) => {
      const isInstalled = installed[plugin.id] !== undefined;
      if (filter === 'installed') return isInstalled;
      if (filter === 'available') return !isInstalled;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'size') {
        return a.size - b.size;
      }
      return a.id.localeCompare(b.id);
    });

  return (
    <div className={`${lab.lab} ${lab.page}`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1 text-2xl font-semibold">Plugin Catalog</h1>
          <p className="text-sm text-[color:color-mix(in_srgb,var(--color-text)_70%,transparent)]">
            Discover sandboxed utilities and keep installed plugins up to date.
          </p>
        </div>
        <div className="flex flex-wrap gap-4" role="group" aria-label="Plugin filters">
          <label className="flex flex-col text-xs uppercase tracking-wide text-[color:color-mix(in_srgb,var(--color-text)_65%,transparent)]">
            Show
            <select
              className="mt-1 min-w-[10rem] rounded border border-[color:var(--kali-border)] bg-[var(--kali-panel)] px-3 py-2 text-sm text-[color:var(--color-text)] shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
              aria-label="Show"
              value={filter}
              onChange={(event) => setFilter(event.target.value as FilterOption)}
            >
              <option value="all">All plugins</option>
              <option value="installed">Installed only</option>
              <option value="available">Available to install</option>
            </select>
          </label>
          <label className="flex flex-col text-xs uppercase tracking-wide text-[color:color-mix(in_srgb,var(--color-text)_65%,transparent)]">
            Sort by
            <select
              className="mt-1 min-w-[10rem] rounded border border-[color:var(--kali-border)] bg-[var(--kali-panel)] px-3 py-2 text-sm text-[color:var(--color-text)] shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
              aria-label="Sort by"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
            >
              <option value="alpha">Name (A–Z)</option>
              <option value="size">Package size</option>
            </select>
          </label>
        </div>
      </div>
      {message && <p role="status" className="mb-3 text-sm">{message}</p>}
      <ul className={lab.catalog} aria-live="polite">
        {filteredPlugins.map((p) => {
          const isInstalled = installed[p.id] !== undefined;
          return (
            <li key={p.id} className="list-none" title={p.description || undefined}>
              <article
                className="flex flex-col gap-4 rounded-xl border border-[color:var(--kali-border)] bg-[var(--kali-panel)] p-5 shadow-kali-panel transition hover:border-[color:var(--color-accent)] focus-within:border-[color:var(--color-accent)]"
              >
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1">
                    <h2 className="text-lg font-semibold leading-tight">{p.id}</h2>
                    {p.description && (
                      <p className="mt-1 text-sm text-[color:color-mix(in_srgb,var(--color-text)_72%,transparent)]">{p.description}</p>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 self-start rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                      isInstalled
                        ? 'border-[color:color-mix(in_srgb,var(--color-accent)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--color-accent)_18%,transparent)] text-[color:var(--color-accent)]'
                        : 'border-[color:var(--kali-border)] bg-[var(--kali-panel-highlight)] text-[color:color-mix(in_srgb,var(--color-text)_75%,transparent)]'
                    }`}
                    aria-label={isInstalled ? 'Plugin installed' : 'Plugin not installed'}
                  >
                    {isInstalled ? 'Installed' : 'Not installed'}
                  </span>
                </header>
                <dl className="grid grid-cols-1 gap-2 text-sm text-[color:color-mix(in_srgb,var(--color-text)_70%,transparent)] sm:grid-cols-2">
                  <div className="flex flex-col">
                    <dt className="text-xs uppercase tracking-wide text-[color:color-mix(in_srgb,var(--color-text)_55%,transparent)]">Sandbox</dt>
                    <dd className="text-[color:var(--color-text)]">
                      {p.sandbox === 'worker' ? 'Worker' : 'Iframe'}
                      <span className="sr-only">
                        {`Sandbox: ${p.sandbox === 'worker' ? 'Worker' : 'Iframe'}`}
                      </span>
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs uppercase tracking-wide text-[color:color-mix(in_srgb,var(--color-text)_55%,transparent)]">Package size</dt>
                    <dd className="text-[color:var(--color-text)]">{formatBytes(p.size)}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    className={`rounded-full px-4 py-2 text-sm font-semibold text-kali-inverse transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)] ${
                      isInstalled
                        ? 'bg-kali-accent hover:bg-[color:color-mix(in_srgb,var(--color-accent)_85%,#000000)]'
                        : 'bg-kali-accent hover:bg-[color:color-mix(in_srgb,var(--color-accent)_85%,#000000)]'
                    }`}
                    onClick={() => install(p)}
                    disabled={isInstalled || installing}
                  >
                    {isInstalled ? 'Installed' : installing ? 'Installing…' : 'Install'}
                  </button>
                  <button
                    className="rounded-full border border-[color:var(--kali-border)] px-4 py-2 text-sm font-semibold text-[color:var(--color-text)] transition hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)] disabled:cursor-not-allowed disabled:border-[color:color-mix(in_srgb,var(--kali-border)_70%,transparent)] disabled:text-[color:color-mix(in_srgb,var(--color-text)_45%,transparent)]"
                    onClick={() => run(p)}
                    disabled={!isInstalled || running}
                    aria-disabled={!isInstalled || running}
                    aria-label={isInstalled ? `Run ${p.id}` : `Run ${p.id} (install required)`}
                  >
                    {running ? 'Running…' : 'Run'}
                  </button>
                  {isInstalled && (
                    <button
                      className="rounded-full border border-[color:color-mix(in_srgb,var(--color-error)_55%,transparent)] px-4 py-2 text-sm font-semibold text-[color:var(--color-error)] transition hover:border-[color:var(--color-error)] hover:bg-[color:color-mix(in_srgb,var(--color-error)_12%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-error)]"
                      onClick={() => uninstall(p.id)}
                      aria-label={`Uninstall ${p.id}`}
                    >
                      Uninstall
                    </button>
                  )}
                </div>
              </article>
            </li>
          );
        })}
        {filteredPlugins.length === 0 && (
          <li className="list-none rounded-xl border border-[color:var(--kali-border)] bg-[var(--kali-panel)] p-6 text-center text-sm text-[color:color-mix(in_srgb,var(--color-text)_60%,transparent)]">
            No plugins match the current filters.
            <button type="button" className={`${lab.secondary} mt-3 block`} onClick={() => setFilter('all')}>
              Show all plugins
            </button>
          </li>
        )}
      </ul>
      {failedRun && (
        <div role="alert" className="mt-4 max-w-xl rounded-lg border border-amber-400/50 p-3 text-sm">
          <h2 className="font-semibold">Failed run · {failedRun.id}</h2>
          <p>{failedRun.output.join(' ')}</p>
          {lastRun && !lastRun.error && <p>Your previous result is still available below.</p>}
        </div>
      )}
      {lastRun && (
        <div className="mt-4 max-w-xl">
          <div className="rounded-lg border border-[color:var(--kali-border)] bg-[var(--kali-panel)] p-4 shadow-kali-panel">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">{failedRun && !lastRun.error ? 'Last successful run' : 'Last Run'}: {lastRun.id}</h2>
              <time className="text-xs text-[color:color-mix(in_srgb,var(--color-text)_65%,transparent)]">
                {formatTimestamp(lastRun.timestamp)}
              </time>
            </div>
            {lastRun.error && (
              <div
                className="mb-3 rounded border border-[color:color-mix(in_srgb,var(--color-error)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--color-error)_18%,var(--kali-panel))] px-3 py-2 text-sm text-[color:var(--color-error)]"
                role="alert"
              >
                The last run reported an error. Review the output below for details.
              </div>
            )}
            <pre className="mb-3 max-h-48 overflow-auto rounded bg-[color:var(--color-dark)] p-3 text-xs">
              {lastRun.output.join('\n')}
            </pre>
            <button
              onClick={exportCsv}
              className="rounded bg-kali-accent px-3 py-1 text-sm font-semibold text-kali-inverse transition hover:bg-[color:color-mix(in_srgb,var(--color-accent)_85%,#000000)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
            >
              Export CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
