'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';
import { flushSync } from 'react-dom';
import apps from '../../apps.config';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { readRecentAppIds } from '../../utils/recentStorage';
import { safeLocalStorage } from '../../utils/safeStorage';
import {
  categoriesFor, defaultFavorites, desktopIcon, indexLauncher, isSubgroup,
  type LauncherEntry,
} from './launcherCatalog';
import styles from './WhiskerMenu.module.css';

const CATEGORY_KEY = 'whisker-menu-category';
const FAVORITES_KEY = 'launcherFavorites';

function readCategory() {
  const id = safeLocalStorage?.getItem(CATEGORY_KEY);
  return id && categoriesFor(id).some(item => item.id === id) ? id : 'favorites';
}

function readFavorites(): string[] {
  try {
    const list = JSON.parse(safeLocalStorage?.getItem(FAVORITES_KEY) ?? 'null');
    if (Array.isArray(list)) return list.filter(id => typeof id === 'string');
  } catch {
    // Malformed preferences shouldn't make the launcher unusable.
  }
  return defaultFavorites;
}

function nextIndex(key: string, current: number, length: number) {
  if (!length) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (key === 'ArrowDown') return (current + 1) % length;
  if (key === 'ArrowUp') return (current + length - 1) % length;
  return null;
}

/** The panel controls which popover is open. Standalone use also works. */
interface WhiskerMenuProps {
  isOpen?: boolean;
  onToggle?: () => void;
  onSession?: () => void;
}

export default function WhiskerMenu({ isOpen, onToggle, onSession }: WhiskerMenuProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const open = isOpen ?? internalOpen;
  const toggle = useCallback(() => {
    if (isOpen === undefined) setInternalOpen(value => !value);
    else onToggle?.();
  }, [isOpen, onToggle]);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || trigger.current?.closest('[inert]')) return;
      const editing = event.target instanceof Element && event.target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="application"]',
      );
      const superKey = !editing && event.key === 'Meta' && !event.ctrlKey && !event.altKey && !event.shiftKey;
      const altF1 = event.key === 'F1' && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
      const ctrlEsc = event.key === 'Escape' && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
      if (superKey || altF1 || ctrlEsc || (open && event.key === 'Escape')) {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [open, toggle]);

  const launch = (id: string) => {
    // Release the focus trap before an existing window takes focus synchronously.
    flushSync(() => {
      setQuery('');
      toggle();
    });
    window.dispatchEvent(new CustomEvent('open-app', { detail: id }));
  };

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={styles.trigger}
        aria-label="Applications menu"
        aria-keyshortcuts="Meta Alt+F1 Control+Escape"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? 'desktop-applications-menu' : undefined}
        title="Applications (Alt+F1)"
        onClick={toggle}
      >
        <img src={desktopIcon('launcher')} alt="" width={24} height={24} draggable={false} />
      </button>
      {open && (
        <Dropdown
          trigger={trigger} close={toggle} launch={launch} onSession={onSession}
          query={query} setQuery={setQuery}
        />
      )}
    </>
  );
}

type DropdownProps = {
  trigger: React.RefObject<HTMLButtonElement | null>;
  close: () => void;
  launch: (id: string) => void;
  onSession?: () => void;
  query: string;
  setQuery: (query: string) => void;
};

function Dropdown({ trigger, close, launch, onSession, query, setQuery }: DropdownProps) {
  const menu = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const categoryButtons = useRef(new Map<string, HTMLButtonElement>());
  const appButtons = useRef(new Map<string, HTMLButtonElement>());
  const pane = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<React.CSSProperties>({});
  const [categoryId, setCategoryId] = useState(readCategory);
  const [recent] = useState(readRecentAppIds);
  const [favorites, setFavorites] = useState(readFavorites);
  const [current, setCurrent] = useState(0);
  const [actions, setActions] = useState<{ app: LauncherEntry; top: number; copied?: boolean; manual?: string } | null>(null);
  const actionPanel = useRef<HTMLDivElement>(null);

  // Opening creates a fresh snapshot, including folders added at runtime.
  const [catalog] = useState(() => indexLauncher(apps));
  const categories = categoriesFor(categoryId);
  const categoryIndex = categories.findIndex(item => item.id === categoryId);
  const category = categories[categoryIndex];
  const favoriteApps = useMemo(() => catalog.resolve(favorites), [catalog, favorites]);
  const results = useMemo(() => {
    if (query.trim()) return catalog.search(query);
    if (category.id === 'favorites') return favoriteApps;
    if (category.id === 'recent') return catalog.resolve(recent);
    if (!category.matches) return catalog.items;
    const matches = catalog.items.filter(category.matches);
    if (!category.featured) return matches;
    return [...catalog.resolve([category.featured]), ...matches.filter(app => app.id !== category.featured)];
  }, [catalog, query, category, recent, favoriteApps]);
  const favoriteIndex = favoriteApps.findIndex(app => app.id === actions?.app.id);
  const showingFavorites = category.id === 'favorites' && !query.trim();

  useFocusTrap(menu, true, { initialFocusRef: search, restoreFocusRef: trigger });

  useLayoutEffect(() => {
    const measure = () => {
      const viewport = window.visualViewport;
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const rootStyle = getComputedStyle(document.documentElement);
      const inset = (side: string) => parseFloat(rootStyle.getPropertyValue(`--safe-area-${side}`)) || 0;
      const top = menu.current?.getBoundingClientRect().top || 0;
      const left = inset('left');
      const width = Math.max(0, Math.min(570, window.innerWidth - left - inset('right')));
      setBounds({ left, width, maxHeight: Math.max(0, bottom - top - inset('bottom')) });
    };
    measure();
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('scroll', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('scroll', measure);
    };
  }, []);

  useEffect(() => {
    const outside = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      // Keep the backdrop mounted through pointer-up so a tap can't activate
      // an underlying game, editor control or window close button.
      if (event.target === backdrop.current) return;
      if (!menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) close();
    };
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('touchstart', outside, true);
    return () => {
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('touchstart', outside, true);
    };
  }, [close, trigger]);

  useLayoutEffect(() => {
    if (pane.current) pane.current.scrollTop = 0;
    categoryButtons.current.get(categoryId)?.scrollIntoView?.({ block: 'nearest' });
  }, [categoryId, query]);

  useLayoutEffect(() => {
    const container = menu.current;
    const panel = actionPanel.current;
    if (!actions || !container || !panel) return;
    const available = container.clientHeight - panel.offsetHeight;
    panel.style.top = `${Math.max(0, Math.min(actions.top, available))}px`;
  }, [actions, bounds]);

  const chooseCategory = (id: string) => {
    setQuery('');
    setCurrent(0);
    setCategoryId(id);
    categoryButtons.current.get(id)?.focus();
    try {
      safeLocalStorage?.setItem(CATEGORY_KEY, id);
    } catch {
      // Keep the current selection in memory if storage is full.
    }
  };

  const focusResult = (index: number) => {
    if (results[index]) appButtons.current.get(results[index].id)?.focus();
  };

  const saveFavorites = (list: string[]) => {
    setFavorites(list);
    try {
      safeLocalStorage?.setItem(FAVORITES_KEY, JSON.stringify(list));
    } catch {
      // The current open menu still works without persistence.
    }
  };

  const moveFavorite = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= favoriteApps.length || to === from) return;
    const list = favoriteApps.map(app => app.id);
    const [id] = list.splice(from, 1);
    list.splice(to, 0, id);
    saveFavorites(list);
    if (showingFavorites) setCurrent(to);
  };

  const openActions = (app: LauncherEntry) => {
    const row = appButtons.current.get(app.id);
    const container = menu.current;
    if (!row || !container) return;
    const top = row.getBoundingClientRect().bottom - container.getBoundingClientRect().top;
    setActions({ app, top });
  };

  const copyLink = async () => {
    if (!actions) return;
    // Preserve any deployment prefix, but never share query parameters or fragments.
    const url = new URL(window.location.origin);
    url.pathname = window.location.pathname;
    url.searchParams.set('app', actions.app.id);
    const copied = await copyToClipboard(url.href);
    setActions(current => current === actions
      ? { ...current, copied, manual: copied ? undefined : url.href }
      : current);
  };

  const closeActions = () => {
    if (actions) appButtons.current.get(actions.app.id)?.focus();
    setActions(null);
  };

  const toggleFavorite = (id: string) => {
    const list = favoriteApps.map(app => app.id);
    if (favoriteIndex === -1) list.push(id);
    else list.splice(favoriteIndex, 1);
    closeActions();
    saveFavorites(list);
    if (showingFavorites) {
      if (!list.length) search.current?.focus();
      else appButtons.current.get(list[Math.min(favoriteIndex, list.length - 1)])?.focus();
    }
  };

  const onResultKey = (event: React.KeyboardEvent, app: LauncherEntry, index: number) => {
    const next = nextIndex(event.key, index, results.length);
    if (event.key === 'ArrowLeft') categoryButtons.current.get(categoryId)?.focus();
    else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openActions(app);
    else if (next !== null) {
      if (showingFavorites && event.ctrlKey) moveFavorite(index, next);
      else focusResult(next);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const empty = query.trim() ? 'No applications found'
    : categoryId === 'recent' ? 'No recently used applications'
    : categoryId === 'favorites' ? 'No favorites yet. Open All Applications and choose an app’s actions to add one.'
    : 'No simulations in this category';

  return (
    <>
      <div
        aria-hidden="true" ref={backdrop} className={styles.backdrop}
        onClick={close}
        onContextMenu={event => { event.preventDefault(); event.stopPropagation(); close(); }}
      />
      <div
        ref={menu}
        id="desktop-applications-menu"
        data-testid="whisker-menu-dropdown"
        role="dialog"
        aria-label="Applications"
        className={styles.menu}
        style={bounds}
        onKeyDown={event => {
          if (event.key === 'Escape' && actions) {
            event.preventDefault();
            event.stopPropagation();
            closeActions();
          } else if (event.key !== 'Escape' && event.key !== 'Meta' && !(event.altKey && event.key === 'F1')) {
            // Leave native text editing intact, but keep keys inside the menu
            // when a background game or app has a document-level listener.
            event.stopPropagation();
          }
        }}
        onPointerDown={event => {
          if (actions && !actionPanel.current?.contains(event.target as Node)) setActions(null);
        }}
      >
        <div className={styles.search}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="7.5" cy="7.5" r="4.8" />
            <path d="m11 11 5 5" />
          </svg>
          <input
            ref={search} type="search" inputMode="search" enterKeyHint="search"
            aria-label="Search applications" aria-controls="whisker-results" value={query}
            onChange={event => { setQuery(event.target.value); setCurrent(0); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
              if (event.key === 'ArrowDown') focusResult(0);
              else if (event.key === 'ArrowUp') focusResult(results.length - 1);
              else if (event.key === 'Enter') {
                if (results[0] && !results[0].disabled) launch(results[0].id);
              } else return;
              event.preventDefault();
            }}
          />
        </div>
        <div className={styles.columns}>
          <div
            role="listbox" aria-label="Application categories" className={styles.categories}
            onKeyDown={event => {
              const next = nextIndex(event.key, categoryIndex, categories.length);
              if (next !== null) chooseCategory(categories[next].id);
              else if (event.key === 'ArrowRight') focusResult(0);
              else if (event.key === 'ArrowLeft') {
                if (isSubgroup(categoryId)) chooseCategory('usual');
                else search.current?.focus();
              } else return;
              event.preventDefault();
            }}
          >
            {categories.map(item => (
              <button
                key={item.id} type="button" role="option"
                ref={node => { if (node) categoryButtons.current.set(item.id, node); else categoryButtons.current.delete(item.id); }}
                className={styles.category}
                data-subgroup={isSubgroup(item.id)}
                data-category={item.id}
                aria-selected={categoryId === item.id}
                tabIndex={categoryId === item.id ? 0 : -1}
                onClick={() => chooseCategory(item.id)}
              >
                <img src={item.icon} width={24} height={24} alt="" draggable={false} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <div ref={pane} className={styles.pane} id="whisker-results">
            <span className="sr-only" role="status">{results.length} results for {query.trim() || category.label}</span>
            {results.length === 0 ? (
              <p className={styles.empty}>{empty}</p>
            ) : (
              <ul data-testid="whisker-menu-app-list">
                {results.map((app, index) => (
                  <li
                    className={styles.row} key={app.id}
                    onContextMenu={event => { event.preventDefault(); event.stopPropagation(); openActions(app); }}
                    onDragOver={event => { if (showingFavorites) event.preventDefault(); }}
                    onDrop={event => {
                      if (!showingFavorites) return;
                      event.preventDefault();
                      const id = event.dataTransfer.getData('application/x-taskbar-app-id');
                      moveFavorite(favoriteApps.findIndex(item => item.id === id), index);
                    }}
                  >
                    <button
                      type="button" className={styles.app}
                      data-app-id={app.id} data-folder={Boolean(app.isFolder)}
                      ref={node => { if (node) appButtons.current.set(app.id, node); else appButtons.current.delete(app.id); }}
                      tabIndex={index === current ? 0 : -1}
                      disabled={app.disabled}
                      title={app.title}
                      onFocus={() => setCurrent(index)}
                      onClick={() => launch(app.id)}
                      onKeyDown={event => onResultKey(event, app, index)}
                      draggable
                      onDragStart={event => {
                        event.dataTransfer.setData('application/x-taskbar-app-id', app.id);
                        event.dataTransfer.setData('application/x-taskbar-section', 'launcher');
                        event.dataTransfer.setData('text/plain', app.id);
                      }}
                    >
                      <img src={app.icon} width={32} height={32} alt="" draggable={false} />
                      <span>{app.title}</span>
                    </button>
                    <button
                      type="button" className={styles.more} tabIndex={index === current ? 0 : -1}
                      aria-label={`Actions for ${app.title}`} aria-expanded={actions?.app.id === app.id}
                      onClick={() => openActions(app)}
                    >⋮</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className={styles.footer}>
          <img src={desktopIcon('avatar')} width={36} height={36} alt="" draggable={false} />
          <strong>kali</strong>
          <button type="button" aria-label="Open settings" title="Settings" onClick={() => launch('settings')}>
            <img src={desktopIcon('settings')} width={24} height={24} alt="" />
          </button>
          {onSession && (
            <button type="button" aria-label="Open session menu" title="Session actions" onClick={onSession}>
              <img src={desktopIcon('session')} width={24} height={24} alt="" />
            </button>
          )}
        </div>
        {actions && (
          <div
            ref={actionPanel}
            className={styles.actions}
            role="group" aria-label={`Actions for ${actions.app.title}`}
            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActions(null); }}
            onKeyDown={event => {
              if (event.target instanceof HTMLInputElement) return;
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
              const next = nextIndex(event.key, buttons.indexOf(event.target as HTMLButtonElement), buttons.length);
              if (next !== null) {
                event.preventDefault();
                buttons[next].focus();
              }
            }}
          >
            <button type="button" autoFocus onClick={() => toggleFavorite(actions.app.id)}>
              {favoriteIndex < 0 ? 'Add to Favorites' : 'Remove from Favorites'}
            </button>
            {favoriteIndex >= 0 && (
              <>
                <button type="button" disabled={favoriteIndex === 0} onClick={() => {
                  moveFavorite(favoriteIndex, favoriteIndex - 1); closeActions();
                }}>Move up in Favorites</button>
                <button type="button" disabled={favoriteIndex === favoriteApps.length - 1} onClick={() => {
                  moveFavorite(favoriteIndex, favoriteIndex + 1); closeActions();
                }}>Move down in Favorites</button>
              </>
            )}
            <button type="button" onClick={() => {
              const detail = { action: actions.app.favourite ? 'unpin' : 'pin', appId: actions.app.id };
              window.dispatchEvent(new CustomEvent('taskbar-command', { detail }));
              close();
            }}>{actions.app.favourite ? 'Unpin from panel' : 'Pin to panel'}</button>
            {!actions.app.id.startsWith('new-folder-') && (
              <button type="button" onClick={copyLink} aria-live="polite">
                {actions.copied ? 'App link copied' : 'Copy app link'}
              </button>
            )}
            {actions.manual && (
              <label className={styles.manualLink}>
                Select and copy this link
                <input aria-label="App link" readOnly value={actions.manual} onFocus={event => event.currentTarget.select()} />
              </label>
            )}
          </div>
        )}
      </div>
    </>
  );
}
