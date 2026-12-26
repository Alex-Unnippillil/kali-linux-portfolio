"use client";

import { useState, useEffect } from 'react';

interface Props {
  children: React.ReactNode;
}

export default function LabMode({ children }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [persistChoice, setPersistChoice] = useState(true);
  const [autoEnable, setAutoEnable] = useState(false);

  useEffect(() => {
    try {
      const storedPersist = localStorage.getItem('lab-mode:persist');
      if (storedPersist === 'false') {
        setPersistChoice(false);
      }

      const storedAuto = localStorage.getItem('lab-mode:auto');
      if (storedAuto === 'true') {
        setAutoEnable(true);
        setEnabled(true);
        return;
      }

      const stored = localStorage.getItem('lab-mode');
      if (storedPersist !== 'false' && stored === 'true') setEnabled(true);
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    try {
      if (persistChoice) {
        localStorage.setItem('lab-mode', String(next));
      } else {
        localStorage.removeItem('lab-mode');
      }
    } catch {
      /* ignore */
    }
  };

  const togglePersist = () => {
    setPersistChoice((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lab-mode:persist', String(next));
        if (!next) {
          localStorage.removeItem('lab-mode');
        } else {
          localStorage.setItem('lab-mode', String(enabled));
        }
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const toggleAutoEnable = () => {
    setAutoEnable((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lab-mode:auto', String(next));
        if (next) {
          setEnabled(true);
          if (persistChoice) {
            localStorage.setItem('lab-mode', 'true');
          }
        }
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const clearState = () => {
    setEnabled(false);
    setAutoEnable(false);
    setPersistChoice(true);
    try {
      localStorage.removeItem('lab-mode:persist');
      localStorage.removeItem('lab-mode');
      localStorage.removeItem('lab-mode:auto');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex h-full flex-col overflow-auto bg-slate-950 text-slate-100">
      <div
        className="shrink-0 border-b border-sky-300/25 bg-sky-400/10 p-3 text-sm text-sky-100"
        aria-label="training banner"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="leading-snug">
            {enabled
              ? 'Lab Mode on: actions stay simulated.'
              : 'Lab Mode off: enable for guided practice.'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={toggle}
              className="rounded-lg bg-sky-300 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-200"
              type="button"
            >
              {enabled ? 'Disable' : 'Enable'}
            </button>
            <details className="rounded-lg border border-sky-200/25 bg-slate-900 p-2 text-left text-sm text-white">
              <summary className="cursor-pointer font-semibold text-sky-100">
                Advanced options
              </summary>
              <div className="mt-2 space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={persistChoice}
                    onChange={togglePersist}
                    aria-label="Remember Lab Mode choice"
                  />
                  <span>Remember this choice</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoEnable}
                    onChange={toggleAutoEnable}
                    aria-label="Auto-enable Lab Mode on open"
                  />
                  <span>Auto-enable on open</span>
                </label>
                <button
                  type="button"
                  onClick={clearState}
                  className="w-full rounded bg-slate-700 px-3 py-2 text-left text-sm font-semibold text-white hover:bg-slate-600"
                >
                  Reset saved state
                </button>
              </div>
            </details>
          </div>
        </div>
      </div>
      {enabled && (
        <div className="mt-2 min-h-48 flex-1 overflow-hidden">
          <div className="h-full overflow-y-auto overflow-x-hidden">{children}</div>
        </div>
      )}
    </div>
  );
}

