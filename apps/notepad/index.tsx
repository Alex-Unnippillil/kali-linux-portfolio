'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import useOPFS from '../../hooks/useOPFS';
import styles from './notepad.module.css';
import { filterNotes, getNoteStats, reconcileNotes, type Note } from './utils';

const STORAGE_KEY = 'kali-notepad-notes';
const ACTIVE_KEY = 'kali-notepad-active-note';

const DEFAULT_NOTE = {
  id: 'about-me',
  title: 'About Me',
  content: `Hey there! 👋

I’m Alex — a security-minded builder who loves crafting playful, interactive experiences. This desktop is my way of blending
retro Linux vibes with modern web tech. Explore around, open apps, and leave yourself a note!

• Passion: UX + security storytelling
• Playground: simulated tools, games, and utilities
• Motto: learn, tinker, and share

Thanks for stopping by!`,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const buildNoteId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
};

const sanitizeFileName = (title: string) => {
  const trimmed = title.trim();
  if (!trimmed) return 'note.txt';
  const safe = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${safe || 'note'}.txt`;
};

const isNote = (item: unknown): item is Note => {
  if (!item || typeof item !== 'object') return false;
  const note = item as Partial<Note>;
  return typeof note.id === 'string' && typeof note.title === 'string' && typeof note.content === 'string';
};

const readNotes = (raw: string): Note[] => {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.length || !parsed.every(isNote)
    || new Set(parsed.map(note => note.id)).size !== parsed.length) {
    throw new Error('Invalid saved notes');
  }
  return parsed;
};

const blankNote = (): Note => {
  const now = new Date().toISOString();
  return { id: buildNoteId(), title: 'Untitled Note', content: '', createdAt: now, updatedAt: now };
};

export default function Notepad() {
  const [notes, setNotes] = useState<Note[]>(() => [DEFAULT_NOTE]);
  const [activeId, setActiveId] = useState(DEFAULT_NOTE.id);
  const [status, setStatus] = useState('');
  const [storage, setStorage] = useState<'loading' | 'ready' | 'unreadable'>('loading');
  const [unsaved, setUnsaved] = useState(false);
  const [conflict, setConflict] = useState('');
  const baseline = useRef<{ raw: string | null; notes: Note[] } | null>(null);
  const [search, setSearch] = useState('');
  const storageWarning = storage === 'unreadable'
    ? 'Saved notes could not be read. Your changes are not saved locally.'
    : unsaved ? 'Changes are not saved locally. Check browser storage or save to Files.' : '';
  const { supported: opfsSupported, getDir, writeFile } = useOPFS();

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw === null ? [DEFAULT_NOTE] : readNotes(raw);
      baseline.current = { raw, notes: parsed };
      const active = window.localStorage.getItem(ACTIVE_KEY);
      setNotes(parsed);
      setActiveId(parsed.find(note => note.id === active)?.id ?? parsed[0].id);
      setStorage('ready');
    } catch {
      setStorage('unreadable');
    }
  }, []);

  useEffect(() => {
    // A state transition keeps initial defaults from overwriting saved notes
    // during Strict Mode's second mount effect.
    const previous = baseline.current;
    if (storage !== 'ready' || !previous) return;
    try {
      let next = notes;
      let selected = activeId;
      // Selecting a note must never write the whole collection back.
      if (previous.notes !== notes || previous.raw === null) {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        let notice = '';
        if (raw !== previous.raw) {
          const stored = raw === null ? [] : readNotes(raw);
          const result = reconcileNotes(previous.notes, notes, stored, activeId, buildNoteId);
          next = result.merged.length ? result.merged : [blankNote()];
          selected = next.find(note => note.id === result.selected)?.id ?? next[0].id;
          notice = result.notice;
        }
        const serialized = JSON.stringify(next);
        window.localStorage.setItem(STORAGE_KEY, serialized);
        baseline.current = { raw: serialized, notes: next };
        if (next !== notes) {
          setNotes(next);
          setActiveId(selected);
          if (notice) {
            setConflict(notice);
            setSearch('');
          }
        }
      }
      window.localStorage.setItem(ACTIVE_KEY, selected);
      setUnsaved(false);
      setStatus('Saved locally');
    } catch {
      setStatus('');
      setUnsaved(true);
    }
  }, [notes, activeId, storage]);

  const activeNote = useMemo(
    () => notes.find((note) => note.id === activeId) ?? notes[0],
    [notes, activeId],
  );

  const visibleNotes = useMemo(() => filterNotes(notes, search), [notes, search]);
  const noteStats = useMemo(
    () => getNoteStats(activeNote?.content ?? ''),
    [activeNote?.content],
  );

  useEffect(() => {
    if (!activeNote) return;
    if (visibleNotes.some((note) => note.id === activeNote.id)) return;
    if (visibleNotes.length > 0) {
      setActiveId(visibleNotes[0].id);
    }
  }, [activeNote, visibleNotes]);

  const updateNote = (id: string, updates: Partial<typeof DEFAULT_NOTE>) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.id === id
          ? { ...note, ...updates, updatedAt: new Date().toISOString() }
          : note,
      ),
    );
  };

  const createNote = useCallback(() => {
    const newNote = blankNote();
    setSearch('');
    setNotes((prev) => [...prev, newNote]);
    setActiveId(newNote.id);
  }, []);

  const deleteNote = () => {
    if (!activeNote) return;
    const next = notes.filter(note => note.id !== activeNote.id);
    if (!next.length) {
      next.push(blankNote());
      setSearch('');
    }
    setNotes(next);
    setActiveId(next[0].id);
  };

  const saveToFiles = useCallback(async () => {
    if (!activeNote) return;
    if (!opfsSupported) {
      setStatus('Files integration is unavailable in this browser.');
      return;
    }
    const dir = await getDir('notes');
    if (!dir) {
      setStatus('Unable to access Files storage.');
      return;
    }
    const filename = sanitizeFileName(activeNote.title);
    const ok = await writeFile(filename, activeNote.content || '', dir);
    setStatus(
      ok ? `Saved to Files/notes/${filename}` : 'Failed to save to Files.',
    );
  }, [activeNote, opfsSupported, getDir, writeFile]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!event.metaKey && !event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'n' && key !== 's') return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'n') createNote();
    else void saveToFiles();
  };

  return (
    <div className={styles.workspace} onKeyDown={onKeyDown} role="region" aria-label="Notepad">
      <div className={`${styles.layout} bg-ub-gedit-dark text-white`}>
        <aside className={`${styles.notes} border-r border-ubt-gedit-blue/60 bg-ub-gedit-darker flex flex-col`}>
          <div className="flex items-center justify-between px-3 py-2 border-b border-ubt-gedit-blue/60">
            <span className="text-sm font-semibold">Notes</span>
            <button
              type="button"
              className="text-xs px-2 py-1 rounded bg-ub-gedit-light hover:bg-ub-gedit-light/80"
              onClick={createNote}
            >
              New
            </button>
          </div>
          <div className="px-3 py-2 border-b border-ubt-gedit-blue/60">
            <label htmlFor="note-search" className="sr-only">
              Search notes
            </label>
            <input
              id="note-search"
              aria-label="Search notes"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes..."
              className="w-full px-2 py-1 text-xs rounded bg-black/20 border border-white/20 focus:outline-none focus:border-white/60"
            />
          </div>
          <div className={`${styles.list} flex-1 overflow-y-auto`}>
            {visibleNotes.length === 0 ? (
              <div className="px-3 py-4 text-xs text-white/60">No matching notes</div>
            ) : null}
            {visibleNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                aria-label={`Open note ${note.title}`}
                aria-pressed={note.id === activeId}
                className={`w-full text-left px-3 py-2 border-b border-white/5 hover:bg-white/5 ${
                  note.id === activeId ? 'bg-sky-800/60' : ''
                }`}
                onClick={() => setActiveId(note.id)}
              >
                <div className="text-sm font-medium truncate">{note.title}</div>
                <div className="text-[11px] text-white/60">
                  {note.updatedAt
                    ? `Updated ${new Date(note.updatedAt).toLocaleString()}`
                    : 'Just now'}
                </div>
              </button>
            ))}
          </div>
        </aside>
        <section className="min-w-0 min-h-64 flex-1 flex flex-col">
          <header className="flex flex-wrap gap-2 items-center justify-between px-4 py-2 border-b border-ubt-gedit-blue/60 bg-ub-gedit-light/40">
            <div className="min-w-0 flex-[1_1_8rem]">
              <label htmlFor="note-title" className="sr-only">
                Note title
              </label>
              <input
                id="note-title"
                aria-label="Note title"
                value={activeNote?.title ?? ''}
                onChange={(event) =>
                  updateNote(activeNote.id, { title: event.target.value })
                }
                className="w-full min-w-0 bg-transparent border-b border-white/40 text-sm font-semibold px-1 focus:outline-none focus:border-white"
                placeholder="Untitled note"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                className="px-2 py-1 rounded border border-white/30 hover:bg-white/10"
                onClick={saveToFiles}
              >
                Save to Files
              </button>
              <button
                type="button"
                className="px-2 py-1 rounded border border-red-400/60 text-red-200 hover:bg-red-500/20"
                onClick={deleteNote}
              >
                Delete
              </button>
            </div>
          </header>
          <div className="min-h-28 flex-1 p-4">
            <label htmlFor="note-content" className="sr-only">
              Note content
            </label>
            <textarea
              id="note-content"
              aria-label="Note content"
              value={activeNote?.content ?? ''}
              onChange={(event) =>
                updateNote(activeNote.id, { content: event.target.value })
              }
              className="w-full h-full resize-none bg-transparent text-sm leading-relaxed focus:outline-none"
              placeholder="Start typing your note..."
            />
          </div>
          <footer className="break-words px-4 py-2 border-t border-ubt-gedit-blue/60 text-xs text-white/70">
            {storageWarning && <p role="alert" className="text-amber-200">{storageWarning}</p>}
            {conflict && (
              <div role="alert" className="flex items-center gap-2 text-amber-200">
                <span>{conflict}</span>
                <button type="button" className="underline" onClick={() => setConflict('')}>Dismiss</button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span role="status" aria-live="polite">
                {status}
              </span>
              <span className="text-white/60">
                {noteStats.words} words • {noteStats.chars} chars
              </span>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}
