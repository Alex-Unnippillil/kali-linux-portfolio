import { safeLocalStorage } from '../../utils/safeStorage';
import { defaultFavorites } from './launcherCatalog';

const key = 'launcherFavorites';
export function readFavorites(): string[] {
  try {
    const list = JSON.parse(safeLocalStorage?.getItem(key) ?? 'null');
    if (Array.isArray(list)) return list.filter((id) => typeof id === 'string');
  } catch {
    // Ignore invalid preferences and fall back to the bundled shortcuts.
  }
  return defaultFavorites;
}

export function storeFavorites(ids: string[]) {
  try {
    if (!safeLocalStorage) return false;
    safeLocalStorage.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

/** A link launches just the app. Never forward search parameters or an open document. */
export function linkToApp(id: string) {
  const url = new URL(window.location.origin);
  url.pathname = window.location.pathname;
  url.searchParams.set('app', id);
  return url.href;
}
