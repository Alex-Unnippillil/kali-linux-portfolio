"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BREAKOUT_COLS,
  BREAKOUT_ROWS,
  BREAKOUT_STORAGE_PREFIX,
  DEFAULT_LAYOUT,
  normalizeLayout,
} from './breakoutPresets';

const cellClass = (cell, active) => {
  const base =
    cell === 0
      ? 'bg-slate-900'
      : cell === 1
        ? 'bg-blue-500'
        : cell === 2
          ? 'bg-emerald-400'
          : 'bg-rose-500';
  return `${base} ${active ? 'ring-2 ring-amber-400' : 'ring-1 ring-slate-700/80'}`;
};

const BRUSHES = [
  { type: 0, label: 'Eraser', key: '1' },
  { type: 1, label: 'Normal brick', key: '2' },
  { type: 2, label: 'Multi-ball brick', key: '3' },
  { type: 3, label: 'Magnet brick', key: '4' },
];

const listSaved = () => {
  const saved = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(BREAKOUT_STORAGE_PREFIX)) {
      saved.push(key.slice(BREAKOUT_STORAGE_PREFIX.length));
    }
  }
  return saved.sort();
};

export default function BreakoutEditor({ onLoad, active = true } = {}) {
  const [grid, setGrid] = useState(() => normalizeLayout(DEFAULT_LAYOUT));
  const [brush, setBrush] = useState(1);
  const [name, setName] = useState('level1');
  const [savedLevels, setSavedLevels] = useState([]);
  const [selectedSaved, setSelectedSaved] = useState('');
  const [importValue, setImportValue] = useState('');
  const [exportValue, setExportValue] = useState('');
  const [notice, setNotice] = useState('');
  const playable = grid.some((row) => row.some(Boolean));
  const pointerDown = useRef(false);

  const refreshSaved = useCallback(() => {
    try {
      setSavedLevels(listSaved());
    } catch {
      setSavedLevels([]);
    }
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    refreshSaved();
    return undefined;
  }, [active, refreshSaved]);

  useEffect(() => {
    if (!active) return undefined;
    const endPointer = () => {
      pointerDown.current = false;
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
    return () => {
      endPointer();
      window.removeEventListener('pointerup', endPointer);
      window.removeEventListener('pointercancel', endPointer);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const handler = (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const match = BRUSHES.find((item) => item.key === e.key);
      if (match) {
        e.preventDefault();
        setBrush(match.type);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [active]);

  const updateCell = useCallback((r, c, value) => {
    setGrid((prev) => {
      const next = prev.map((row) => row.slice());
      next[r][c] = value;
      return next;
    });
  }, []);

  const handlePaint = useCallback(
    (r, c) => {
      updateCell(r, c, brush);
    },
    [brush, updateCell],
  );

  const handlePointerDown = useCallback(
    (r, c) => {
      pointerDown.current = true;
      handlePaint(r, c);
    },
    [handlePaint],
  );

  const handlePointerEnter = useCallback(
    (r, c) => {
      if (pointerDown.current) handlePaint(r, c);
    },
    [handlePaint],
  );

  const handleCellKey = useCallback(
    (e, r, c) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handlePaint(r, c);
      }
    },
    [handlePaint],
  );

  const saveLevel = useCallback(() => {
    if (!name.trim()) {
      setNotice('Enter a level name before saving.');
      return;
    }
    try {
      localStorage.setItem(
        `${BREAKOUT_STORAGE_PREFIX}${name}`,
        JSON.stringify(grid),
      );
    } catch {
      setNotice('Could not save here. Export JSON to keep a copy.');
      return;
    }
    refreshSaved();
    setSelectedSaved(name);
    setNotice('Layout saved.');
  }, [grid, name, refreshSaved]);

  const loadLevel = useCallback(
    (levelName) => {
      if (!levelName) return;
      try {
        const raw = localStorage.getItem(
          `${BREAKOUT_STORAGE_PREFIX}${levelName}`,
        );
        if (!raw) {
          setNotice('That layout is no longer available.');
          return;
        }
        const parsed = JSON.parse(raw);
        setGrid(normalizeLayout(parsed));
        setName(levelName);
        setNotice('Layout loaded.');
      } catch {
        setNotice('Could not open the saved layout.');
      }
    },
    [],
  );

  const deleteLevel = useCallback(
    (levelName) => {
      if (!levelName) return;
      if (!window.confirm(`Delete "${levelName}"?`)) return;
      try {
        localStorage.removeItem(`${BREAKOUT_STORAGE_PREFIX}${levelName}`);
      } catch {
        setNotice('Could not delete the saved layout.');
        return;
      }
      setNotice('Layout deleted.');
      refreshSaved();
      if (selectedSaved === levelName) setSelectedSaved('');
    },
    [refreshSaved, selectedSaved],
  );

  const clearGrid = useCallback(() => {
    setNotice('');
    setGrid(Array.from({ length: BREAKOUT_ROWS }, () => Array(BREAKOUT_COLS).fill(0)));
  }, []);

  const playLevel = useCallback(() => {
    onLoad?.(grid, name);
  }, [grid, name, onLoad]);

  const exportJson = useCallback(() => {
    const payload = JSON.stringify(grid, null, 2);
    setExportValue(payload);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(payload).catch(() => {
        /* ignore */
      });
    }
  }, [grid]);

  const exportUrl = useCallback(() => {
    try {
      const encoded = btoa(JSON.stringify(grid));
      const url = `${window.location.origin}${window.location.pathname}?app=breakout&level=${encodeURIComponent(encoded)}`;
      setExportValue(url);
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).catch(() => {
          /* ignore */
        });
      }
    } catch {
      /* ignore */
    }
  }, [grid]);

  const importLayout = useCallback(() => {
    if (!importValue.trim()) return;
    try {
      let payload = importValue.trim();
      if (payload.includes('level=')) {
        const url = new URL(payload, window.location.origin);
        payload = url.searchParams.get('level') || payload;
      }
      const decoded = payload.startsWith('[')
        ? JSON.parse(payload)
        : JSON.parse(atob(payload));
      if (!Array.isArray(decoded) || !decoded.every(Array.isArray)) {
        setNotice('Enter a grid of brick rows or a share URL.');
        return;
      }
      setGrid(normalizeLayout(decoded));
      setNotice('Layout imported.');
    } catch {
      setNotice('Could not read that layout. Check the JSON or share URL.');
    }
  }, [importValue]);

  const savedOptions = useMemo(
    () =>
      savedLevels.map((level) => (
        <option key={level} value={level}>
          {level}
        </option>
      )),
    [savedLevels],
  );

  return (
    <div className="text-white space-y-3">
      {notice && <div role="status" className="sticky top-0 z-10 rounded bg-slate-800 p-2 text-sm text-cyan-100">{notice}</div>}
      <div className="text-xs uppercase tracking-wide text-slate-400">
        Brush (1-4)
      </div>
      <div className="flex flex-wrap gap-2">
        {BRUSHES.map((item) => (
          <button
            key={item.type}
            type="button"
            aria-label={`${item.label} (${item.key})`}
            onClick={() => setBrush(item.type)}
            className={`flex items-center gap-2 rounded px-2 py-1 text-xs ${
              brush === item.type ? 'ring-2 ring-amber-400' : 'ring-1 ring-slate-600'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded ${
                item.type === 0
                  ? 'bg-slate-900'
                  : item.type === 1
                    ? 'bg-blue-500'
                    : item.type === 2
                      ? 'bg-emerald-400'
                      : 'bg-rose-500'
              }`}
            />
            {item.label}
          </button>
        ))}
      </div>
      <div className="text-xs text-slate-400">
        Legend: blue = normal, green = multi-ball, red = magnet.
      </div>
      <div
        className="grid gap-1 select-none"
        style={{ gridTemplateColumns: `repeat(${BREAKOUT_COLS}, 20px)` }}
        role="grid"
        aria-label="Breakout level editor grid"
      >
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onPointerDown={() => handlePointerDown(r, c)}
              onPointerEnter={() => handlePointerEnter(r, c)}
              onKeyDown={(e) => handleCellKey(e, r, c)}
              className={cellClass(cell, brush === cell)}
              style={{ width: 20, height: 12 }}
              aria-label={`Cell ${r + 1}-${c + 1}`}
            />
          )),
        )}
      </div>
      <div className="space-y-2">
        <label className="text-xs uppercase tracking-wide text-slate-400">
          Level name
        </label>
        <input
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-white"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Level name"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={saveLevel}
          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
        >
          Save
        </button>
        <button
          type="button"
          onClick={clearGrid}
          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={playLevel}
          disabled={!playable}
          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
        >
          Play
        </button>
        {!playable && <p className="self-center text-xs text-amber-200">Add a brick to play.</p>}
      </div>
      <div className="space-y-2">
        <label className="text-xs uppercase tracking-wide text-slate-400">
          Saved layouts
        </label>
        <select
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-white"
          value={selectedSaved}
          onChange={(e) => {
            setSelectedSaved(e.target.value);
            loadLevel(e.target.value);
          }}
          aria-label="Saved layouts"
        >
          <option value="">Select a saved layout</option>
          {savedOptions}
        </select>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadLevel(selectedSaved)}
            disabled={!selectedSaved}
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
          >
            Load
          </button>
          <button
            type="button"
            onClick={() => deleteLevel(selectedSaved)}
            disabled={!selectedSaved}
            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <label className="text-xs uppercase tracking-wide text-slate-400">
          Import JSON or URL
        </label>
        <textarea
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
          rows={3}
          value={importValue}
          onChange={(e) => setImportValue(e.target.value)}
          placeholder="Paste JSON or share URL"
          aria-label="Import layout"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={importLayout}
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
          >
            Import
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={exportUrl}
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
          >
            Copy share URL
          </button>
        </div>
        {exportValue ? (
          <input
            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
            readOnly
            value={exportValue}
            aria-label="Exported layout"
          />
        ) : null}
      </div>
    </div>
  );
}
