"use client";

import { isBrowser } from '../../utils/env';
import { getDb } from '../../utils/safeIDB';

// Each app window owns its DOM and listeners. Reopening must initialize again.
export function mountStickyNotes(root) {
const notesContainer = root.querySelector('#notes');
const addNoteBtn = root.querySelector('#add-note');
const status = root.querySelector('#notes-status');
const undoBtn = root.querySelector('#undo-note');
let disposed = false;
let undoNote = null;
const cleanups = [];
let legacyBackup = null;
const report = (message) => { if (!disposed && status) status.textContent = message; };

const DEFAULT_NOTE_COLOR_TOKEN = '--sticky-note-surface';
const LEGACY_DEFAULT_COLOR = '#fffa65';
const LIGHT_INK_TOKEN = '--kali-terminal-text';
const DARK_INK_TOKEN = '--kali-bg-solid';

function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const sixDigit = trimmed.match(/^#([0-9a-f]{6})$/i);
  if (sixDigit) {
    return `#${sixDigit[1].toLowerCase()}`;
  }

  const short = trimmed.match(/^#([0-9a-f]{3})$/i);
  if (short) {
    return (
      '#' +
      short[1]
        .toLowerCase()
        .split('')
        .map((char) => char + char)
        .join('')
    );
  }

  const rgb = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i,
  );
  if (rgb) {
    const components = rgb.slice(1, 4).map((valuePart) => {
      const parsed = Number.parseInt(valuePart, 10);
      if (Number.isNaN(parsed)) return 0;
      return Math.min(255, Math.max(0, parsed));
    });
    return (
      '#' +
      components
        .map((component) => component.toString(16).padStart(2, '0'))
        .join('')
    ).toLowerCase();
  }

  return null;
}

function toHexColor(value, fallback = LEGACY_DEFAULT_COLOR) {
  const fallbackHex = normalizeHex(fallback) ?? normalizeHex(LEGACY_DEFAULT_COLOR) ?? '#fffa65';
  const normalized = normalizeHex(value);
  return (normalized ?? fallbackHex).toLowerCase();
}

function getTokenColor(tokenName, fallback = LEGACY_DEFAULT_COLOR) {
  const fallbackHex = toHexColor(fallback);
  if (!isBrowser || !tokenName) {
    return fallbackHex;
  }
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(tokenName);
    if (!raw) {
      return fallbackHex;
    }
    return toHexColor(raw, fallbackHex);
  } catch (err) {
    console.warn(`Failed to read CSS token ${tokenName}`, err);
    return fallbackHex;
  }
}

function getDefaultNoteColor() {
  return getTokenColor(DEFAULT_NOTE_COLOR_TOKEN, LEGACY_DEFAULT_COLOR);
}

function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  if ([r, g, b].some((component) => Number.isNaN(component))) return null;
  return { r, g, b };
}

function getRelativeLuminance({ r, g, b }) {
  const transform = (value) => {
    const ratio = value / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : Math.pow((ratio + 0.055) / 1.055, 2.4);
  };
  const [rLin, gLin, bLin] = [r, g, b].map(transform);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

function getInkColorForBackground(hexColor) {
  const lightInk = getTokenColor(LIGHT_INK_TOKEN, '#f8fafc');
  const darkInk = getTokenColor(DARK_INK_TOKEN, '#0b121a');
  const rgb = hexToRgb(hexColor);
  if (!rgb) return lightInk;
  const luminance = getRelativeLuminance(rgb);
  // Choose the larger contrast ratio, including mid-tone custom colors.
  const inkContrast = (ink) => {
    const value = getRelativeLuminance(hexToRgb(ink) ?? { r: 0, g: 0, b: 0 });
    return (Math.max(luminance, value) + 0.05) / (Math.min(luminance, value) + 0.05);
  };
  return inkContrast(darkInk) > inkContrast(lightInk) ? darkInk : lightInk;
}

function normalizeNote(note) {
  if (!note) return false;
  let mutated = false;
  const fallbackColor = toHexColor(note.color);
  if (fallbackColor !== note.color) {
    note.color = fallbackColor;
    mutated = true;
  }
  if (!note.colorToken && fallbackColor === toHexColor(LEGACY_DEFAULT_COLOR)) {
    note.colorToken = DEFAULT_NOTE_COLOR_TOKEN;
    mutated = true;
  }
  const resolvedColor = note.colorToken
    ? getTokenColor(note.colorToken, fallbackColor)
    : fallbackColor;
  if (resolvedColor !== note.color) {
    note.color = resolvedColor;
    mutated = true;
  }
  return mutated;
}

function applyNoteColorToElement(note, el) {
  const resolvedColor = note.colorToken
    ? getTokenColor(note.colorToken, note.color)
    : toHexColor(note.color);
  note.color = resolvedColor;
  const inkColor = getInkColorForBackground(resolvedColor);
  if (el) {
    el.style.setProperty('--note-color', resolvedColor);
    el.style.setProperty('--note-ink', inkColor);
    el.style.backgroundColor = resolvedColor;
    el.style.color = inkColor;
    if (note.colorToken) {
      el.dataset.colorToken = note.colorToken;
    } else {
      delete el.dataset.colorToken;
    }
  }
  return { background: resolvedColor, ink: inkColor };
}

const DB_NAME = 'stickyNotes';
const STORE_NAME = 'notes';
const DB_VERSION = 1;

let dbPromise = null;
function getDB() {
  if (!dbPromise) {
    dbPromise = getDb(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      },
      blocked() {
        console.error('Sticky notes DB upgrade blocked');
      },
      blocking() {
        console.warn('Waiting for other tabs to close the Sticky notes DB');
      },
    });
  }
  return dbPromise;
}

let notes = [];
const pendingSaves = new Set();
const lastSaved = new Map();
let recovered = false;
// Only write changed records. A second window can have an older copy of
// every other note. Retain failed changes for the next transaction.
const changes = new Map();
function saveNotes(note, remove = false) {
  if (note) changes.set(note.id, remove ? null : { ...note });
  else for (const item of notes) changes.set(item.id, { ...item });
  report('Saving…');
  // IndexedDB serializes read-write transactions on the same store. Enqueue
  // every save now, including edits immediately followed by a window close.
  const pending = persistNotes(new Map(changes));
  pendingSaves.add(pending);
  void pending.finally(() => pendingSaves.delete(pending));
  return pending;
}

async function persistNotes(snapshot) {
  try {
    const dbp = getDB();
    if (!dbp) { report('Storage unavailable. Keep this window open to retain your notes.'); return; }
    const db = await dbp;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const copies = [];
    try {
      for (const [id, note] of snapshot) {
        // Compare and preserve both versions inside one atomic transaction.
        const current = await tx.store.get(id);
        if (current && current.content !== lastSaved.get(id) && current.content !== note?.content) {
          const copy = { ...current, id: globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random(),
            x: 16, y: Math.max(16, ...notes.map(n => (n.y || 0) + (n.height || 200) + 16)) };
          await tx.store.put(copy);
          copies.push(copy);
        }
        if (note === null) await tx.store.delete(id);
        else await tx.store.put(note);
      }
      await tx.done;
    } catch (error) {
      // A synchronous put failure can leave the transaction open.
      try { tx.abort(); } catch { /* Already aborted by IndexedDB. */ }
      await tx.done.catch(() => {});
      throw error;
    }
    for (const [id, note] of snapshot) {
      if (note) lastSaved.set(id,note.content);
      else lastSaved.delete(id);
      if (changes.get(id) === note) changes.delete(id);
    }
    for (const copy of copies) {
      notes.push(copy);
      lastSaved.set(copy.id,copy.content);
      createNoteElement(copy);
      recovered = true;
    }
    if (legacyBackup !== null) {
      if (localStorage.getItem('stickyNotes') === legacyBackup) {
        localStorage.removeItem('stickyNotes');
      }
      legacyBackup = null;
    }
    if (!changes.size) report(recovered
      ? 'Saved both versions. The other tab’s text is in a separate note below.'
      : 'Saved on this device');
  } catch (err) {
    report('Could not save. Keep this window open and copy important notes.');
    console.error('Failed to save notes', err);
  }
}

function createNoteElement(note) {
  if (disposed || !notesContainer) return;
  normalizeNote(note);
  const el = document.createElement('div');
  el.className = 'note';
  el.style.left = note.x + 'px';
  el.style.top = note.y + 'px';
  el.style.width = (note.width || 200) + 'px';
  el.style.height = (note.height || 200) + 'px';
  el.dataset.id = note.id;

  const { background } = applyNoteColorToElement(note, el);

  const controls = document.createElement('div');
  controls.className = 'controls';

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = background;
  colorInput.defaultValue = background;
  colorInput.setAttribute('aria-label', 'Note color');
  colorInput.title = 'Choose note color';
  colorInput.addEventListener('input', (e) => {
    const nextColor = toHexColor(e.target.value, note.color);
    const defaultColor = getDefaultNoteColor();
    note.color = nextColor;
    if (nextColor === defaultColor) {
      note.colorToken = DEFAULT_NOTE_COLOR_TOKEN;
    } else if (note.colorToken) {
      delete note.colorToken;
    }
    const applied = applyNoteColorToElement(note, el);
    colorInput.value = applied.background;
    void saveNotes(note);
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Delete';
  deleteBtn.className = 'delete-note';
  deleteBtn.setAttribute('aria-label', 'Delete note');
  deleteBtn.addEventListener('click', () => {
    undoNote = { ...note };
    if (undoBtn) undoBtn.hidden = false;
    notes = notes.filter((n) => n.id !== note.id);
    el.remove();
    void saveNotes(note, true);
  });

  controls.appendChild(colorInput);
  controls.appendChild(deleteBtn);
  el.appendChild(controls);

  const textarea = document.createElement('textarea');
  textarea.setAttribute('aria-label', 'Note text');
  textarea.placeholder = 'Write a note…';
  textarea.value = note.content;
  textarea.addEventListener('input', (e) => {
    note.content = e.target.value;
    void saveNotes(note);
  });
  el.appendChild(textarea);
  el.addEventListener('mouseup', () => {
    if (el.offsetWidth === note.width && el.offsetHeight === note.height) return;
    note.width = el.offsetWidth;
    note.height = el.offsetHeight;
    void saveNotes(note);
  });

  enableDrag(el, note);
  notesContainer.appendChild(el);
  return textarea;
}

function addNote(content = '') {
  const defaultColor = getDefaultNoteColor();
  const columns = Math.max(1, Math.floor(((notesContainer?.clientWidth || 0) - 16) / 216));
  const occupied = [...notes];
  let slot = 0;
  while (occupied.some(item => {
    const x = 16 + (slot % columns) * 216;
    const y = 16 + Math.floor(slot / columns) * 216;
    return x < item.x + (item.width || 200) && x + 200 > item.x &&
      y < item.y + (item.height || 200) && y + 200 > item.y;
  }) && slot < notes.length * 8) slot++;
  const note = {
    id: Date.now() + Math.random(),
    content,
    x: 16 + (slot % columns) * 216,
    y: 16 + Math.floor(slot / columns) * 216,
    color: defaultColor,
    colorToken: DEFAULT_NOTE_COLOR_TOKEN,
    width: 200,
    height: 200,
  };
  notes.push(note);
  createNoteElement(note)?.focus();
  void saveNotes(note);
}

function enableDrag(el, note) {
  let offsetX, offsetY;
  function onMouseDown(e) {
    if (['TEXTAREA', 'INPUT', 'BUTTON'].includes(e.target.tagName) || getComputedStyle(el).position !== 'absolute') return;
    offsetX = e.clientX - el.offsetLeft;
    offsetY = e.clientY - el.offsetTop;
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    e.preventDefault();
  }
  function onMouseMove(e) {
    note.x = Math.max(0, Math.min(notesContainer.clientWidth - el.offsetWidth, e.clientX - offsetX));
    note.y = Math.max(0, e.clientY - offsetY);
    el.style.left = note.x + 'px';
    el.style.top = note.y + 'px';
  }
  function onMouseUp() {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    void saveNotes(note);
  }
  el.addEventListener('mousedown', onMouseDown);
  cleanups.push(() => {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  });
}
async function init() {
  try {
    const dbp = getDB();
    if (!dbp) { report('Storage unavailable. Keep this window open to retain your notes.'); return; }
    const db = await dbp;
    if (disposed) return;
    notes = (await db.getAll(STORE_NAME)) ?? [];
    notes.forEach(note => lastSaved.set(note.id,note.content));

    if (disposed) return;
    let migrated = false;
    notes = notes.map((note) => {
      if (!note) return note;
      if (normalizeNote(note)) {
        migrated = true;
      }
      return note;
    });

    if (notes.length === 0) {
      const raw = localStorage.getItem('stickyNotes');
      const legacyNotes = JSON.parse(raw || '[]');
      if (legacyNotes.length) {
        notes = legacyNotes.map((legacyNote) => {
          normalizeNote(legacyNote);
          return legacyNote;
        });
        migrated = true;
        legacyBackup = raw;
      }
    }

    if (migrated) {
      await saveNotes();
    } else {
      report(notes.length ? 'Saved on this device' : 'Add your first note. Notes stay on this device.');
    }

    notes.forEach(createNoteElement);

    const params = new URLSearchParams(location.search);
    const sharedText = params.get('text');
    if (sharedText) {
      addNote(sharedText);
      params.delete('text');
      history.replaceState(history.state, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
    }
  } catch (err) {
    report('Could not load saved notes. Existing saved data has not been erased.');
    console.error('Failed to load notes', err);
    try {
      notes = JSON.parse(localStorage.getItem('stickyNotes') || '[]') || [];
      notes = notes.map((note) => {
        normalizeNote(note);
        return note;
      });
      notes.forEach(createNoteElement);
    } catch (e) {
      console.error('Failed to load legacy notes', e);
    }
  }
}

const onAdd = () => addNote('');
const onUndo = () => {
  if (!undoNote) return;
  notes.push(undoNote);
  createNoteElement(undoNote);
  void saveNotes(undoNote);
  undoNote = null;
  if (undoBtn) undoBtn.hidden = true;
};
if (isBrowser && addNoteBtn) {
  // Do not allow a click to race the initial database read.
  addNoteBtn.disabled = true;
  addNoteBtn.addEventListener('click', onAdd);
  undoBtn?.addEventListener('click', onUndo);
  void init().finally(() => { if (!disposed) addNoteBtn.disabled = false; });
}
return () => {
  disposed = true;
  addNoteBtn?.removeEventListener('click', onAdd);
  undoBtn?.removeEventListener('click', onUndo);
  cleanups.forEach((cleanup) => cleanup());
  void Promise.allSettled([...pendingSaves]).then(() => dbPromise).then((db) => db?.close()).catch(() => {});
  notesContainer?.replaceChildren();
};
}
