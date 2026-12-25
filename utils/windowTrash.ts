import type { TrashItem } from '../apps/trash/state';

const key = 'window-trash';

function isTrashItem(value: unknown): value is TrashItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<TrashItem>;
  return typeof item.id === 'string' && typeof item.title === 'string' &&
    Number.isFinite(item.closedAt) && (item.icon == null || typeof item.icon === 'string') &&
    (item.image == null || typeof item.image === 'string');
}

// A failed read must never turn into an empty list written over a user's history.
export function readWindowTrash(): TrashItem[] | null {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(data) || !data.every(isTrashItem)) return null;
    const days = Number(window.localStorage.getItem('trash-purge-days') || 30);
    const retention = Number.isFinite(days) && days >= 0 ? days : 30;
    const cutoff = Date.now() - retention * 86400000;
    return data.filter(item => item.closedAt >= cutoff);
  } catch {
    return null;
  }
}

export function writeWindowTrash(items: TrashItem[]): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event('trash-change'));
  return true;
}

export function rememberClosedWindow(entry: TrashItem): boolean {
  const items = readWindowTrash();
  if (!items) return false;
  if (writeWindowTrash([...items, entry])) return true;
  // A preview can exceed the remaining quota. Retry with the small shortcut.
  return Boolean(entry.image) && writeWindowTrash([...items, { ...entry, image: undefined }]);
}
