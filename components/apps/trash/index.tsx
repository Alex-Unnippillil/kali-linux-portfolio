'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

import type { TrashItem } from '../../../apps/trash/state';
import { readWindowTrash, writeWindowTrash } from '../../../utils/windowTrash';

interface TrashProps {
  openApp: (id: string) => void;
  windowMeta?: { isFocused: boolean; isMinimized: boolean };
}

type SortMode = 'newest' | 'oldest' | 'title';

const formatAge = (closedAt: number): string => {
  const diff = Date.now() - closedAt;
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  if (days > 0) return `${days} day${days !== 1 ? 's' : ''} ago`;
  const hours = Math.floor(diff / (60 * 60 * 1000));
  if (hours > 0) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  const minutes = Math.floor(diff / (60 * 1000));
  if (minutes > 0) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  return 'Just now';
};

const getItemKey = (item: TrashItem): string => `${item.id}-${item.closedAt}`;

export default function Trash({ openApp, windowMeta }: TrashProps) {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [storageError, setStorageError] = useState('');

  useEffect(() => {
    const refresh = () => {
      const next = readWindowTrash();
      setStorageError(next ? '' : 'Could not read Trash. Saved history was left unchanged.');
      setItems(next ?? []);
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'window-trash' || event.key === 'trash-purge-days') refresh();
    };
    window.addEventListener('trash-change', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('trash-change', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);


  const visibleItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filtered = normalizedQuery
      ? items.filter((item) => item.title.toLowerCase().includes(normalizedQuery))
      : items;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'newest') return b.closedAt - a.closedAt;
      if (sortMode === 'oldest') return a.closedAt - b.closedAt;
      return a.title.localeCompare(b.title);
    });
  }, [items, searchQuery, sortMode]);

  const selectedItem = visibleItems.find(item => getItemKey(item) === selectedKey);

  // Confirmation can outlive this snapshot when another tab changes Trash.
  const commit = useCallback((targets: TrashItem[], reopen: boolean) => {
    const latest = readWindowTrash();
    const keys = new Set(targets.map(getItemKey));
    setSelectedKey(null);
    if (!latest || latest.filter(item => keys.has(getItemKey(item))).length !== keys.size) {
      if (latest) setItems(latest);
      setStorageError('Trash changed while you were reviewing it. Check the current list and try again.');
      return;
    }
    const remaining = latest.filter(item => !keys.has(getItemKey(item)));
    if (!writeWindowTrash(remaining)) {
      setStorageError('Could not save changes. Check browser storage space and permissions.');
      return;
    }
    setItems(remaining);
    setStorageError('');
    if (reopen) targets.forEach(item => openApp(item.id));
  }, [openApp]);

  const restore = useCallback(() => {
    if (selectedItem && window.confirm('Restore ' + selectedItem.title + '?')) commit([selectedItem], true);
  }, [selectedItem, commit]);

  const remove = useCallback(() => {
    if (selectedItem && window.confirm('Delete ' + selectedItem.title + '?')) commit([selectedItem], false);
  }, [selectedItem, commit]);

  const restoreAll = () => {
    if (items.length && window.confirm('Restore all windows?')) commit(items, true);
  };

  const empty = () => {
    if (items.length && window.confirm('Empty trash?')) commit(items, false);
  };

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (windowMeta && (!windowMeta.isFocused || windowMeta.isMinimized)) return;
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (!selectedItem || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target instanceof Element && e.target.closest('input,textarea,select,button,[contenteditable="true"]')) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove();
      } else if (e.key === 'Enter' || e.key.toLowerCase() === 'r') {
        e.preventDefault();
        restore();
      }
    },
    [selectedItem, remove, restore, windowMeta]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleKey]);

  return (
    <div className="w-full h-full flex flex-col overflow-y-auto bg-slate-950 text-white select-none">
      <div className="flex flex-wrap shrink-0 gap-1 items-center justify-between w-full bg-slate-800 text-sm p-1">
        <span className="font-semibold ml-2 text-sky-200">Trash</span>
        <div className="flex flex-wrap">
          <button
            onClick={restore}
            disabled={!selectedItem}
            className="border border-black bg-black bg-opacity-50 px-2 py-1.5 my-1 mx-1 rounded hover:bg-opacity-80 focus:outline-none focus:ring-2 focus:ring-ub-orange disabled:opacity-50"
          >
            Restore
          </button>
          <button
            onClick={restoreAll}
            disabled={items.length === 0}
            className="border border-black bg-black bg-opacity-50 px-2 py-1.5 my-1 mx-1 rounded hover:bg-opacity-80 focus:outline-none focus:ring-2 focus:ring-ub-orange disabled:opacity-50"
          >
            Restore All
          </button>
          <button
            onClick={remove}
            disabled={!selectedItem}
            className="border border-black bg-black bg-opacity-50 px-2 py-1.5 my-1 mx-1 rounded hover:bg-opacity-80 focus:outline-none focus:ring-2 focus:ring-ub-orange disabled:opacity-50"
          >
            Delete
          </button>
          <button
            onClick={empty}
            disabled={items.length === 0}
            className="border border-black bg-black bg-opacity-50 px-2 py-1.5 my-1 mx-1 rounded hover:bg-opacity-80 focus:outline-none focus:ring-2 focus:ring-ub-orange disabled:opacity-50"
          >
            Empty
          </button>
        </div>
      </div>

      <div className="flex flex-wrap shrink-0 items-center justify-between gap-2 p-2 border-b border-black border-opacity-30 text-xs bg-black bg-opacity-20">
        <label className="flex min-w-0 items-center gap-2">
          <span className="text-gray-300">Search</span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find closed windows"
            className="min-w-0 px-2 py-1.5 rounded bg-black bg-opacity-50 border border-gray-700 focus:outline-none focus:ring-1 focus:ring-ub-orange"
            aria-label="Search trash items"
          />
        </label>

        <label className="flex min-w-0 items-center gap-2">
          <span className="text-gray-300">Sort</span>
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="min-w-0 px-2 py-1.5 rounded bg-black bg-opacity-50 border border-gray-700 focus:outline-none focus:ring-1 focus:ring-ub-orange"
            aria-label="Sort trash items"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title (A-Z)</option>
          </select>
        </label>

        <div className="text-right break-words min-w-0 text-gray-300">
          <p>
            Showing {visibleItems.length} of {items.length} item{items.length !== 1 ? 's' : ''}
          </p>
          {selectedItem && <p className="text-sky-200">Selected: {selectedItem.title}</p>}
        </div>
      </div>

      {storageError && <p role="alert" className="px-3 py-2 text-sm text-amber-200">{storageError}</p>}
      <div className="flex flex-wrap content-start min-h-24 p-2 overflow-auto">
        {!storageError && items.length === 0 && (
          <div className="mx-auto mt-6 max-w-xs p-3 text-center">
            <svg aria-hidden="true" viewBox="0 0 48 48" width="56" height="56" className="mx-auto text-sky-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M7 12h34M16 12l2-6h12l2 6M11 16l2 23q0 3 4 3h14q4 0 4-3l2-23" />
              <path d="m20 20 1 14m7-14-1 14" />
            </svg>
            <p className="mt-2 font-medium">Trash is empty</p>
            <p className="mt-1 text-sm text-slate-300">Closed windows appear here. Select one to reopen the app.</p>
          </div>
        )}
        {items.length > 0 && visibleItems.length === 0 && (
          <div className="w-full text-center mt-8 text-slate-300">
            <p>No deleted apps match your search.</p>
            <button type="button" onClick={() => { setSearchQuery(''); searchInputRef.current?.focus(); }}
              className="mt-2 rounded-md bg-sky-300 px-3 py-2 text-sm font-semibold text-slate-950">
              Clear search
            </button>
          </div>
        )}

        {visibleItems.map((item) => {
          const itemKey = getItemKey(item);
          const isSelected = selectedKey === itemKey;

          return (
            <div
              key={itemKey}
              role="button"
              aria-pressed={isSelected}
              tabIndex={0}
              onFocus={() => setSelectedKey(itemKey)}
              onKeyDown={(event) => {
                if (event.key === ' ') {
                  event.preventDefault();
                  setSelectedKey(itemKey);
                }
              }}
              onClick={() => setSelectedKey(itemKey)}
              onDoubleClick={() => {
                setSelectedKey(itemKey);
                commit([item], true);
              }}
              className={`m-1.5 rounded-xl border p-2 w-32 cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-300 ${isSelected ? 'bg-sky-950 border-sky-300' : 'bg-slate-900 border-slate-700 hover:border-slate-500'}`}
            >
              {item.image ? (
                <img src={item.image} alt="" className="h-20 w-full object-cover" />
              ) : item.icon ? (
                <img src={item.icon} alt="" className="h-20 w-20 mx-auto object-contain" />
              ) : null}
              <p className="text-center text-xs truncate mt-1" title={item.title}>
                {item.title}
              </p>
              <p className="text-center text-xs text-slate-300" aria-label={`Closed ${formatAge(item.closedAt)}`}>
                {formatAge(item.closedAt)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
