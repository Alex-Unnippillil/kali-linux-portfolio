import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

// A space may be saved as a key or as the legacy KeyboardEvent.code.
const comparable = (key) => key === 'Space' ? ' ' : key.toLowerCase();

const presets = new Map();
const subscribers = new Map();
const pendingReads = new Map();
const pendingWrites = new Map();

export const getMapping = (gameId, defaults = {}) =>
  presets.has(gameId) ? { ...defaults, ...presets.get(gameId) } : defaults;

function publish(gameId, mapping) {
  presets.set(gameId, mapping);
  subscribers.get(gameId)?.forEach((notify) => notify());
}

async function getFile(gameId, create) {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle('controls', { create });
  return dir.getFileHandle(`${gameId}.json`, { create });
}

async function readMapping(gameId) {
  let mapping;
  try {
    const file = await getFile(gameId, false);
    mapping = JSON.parse(await (await file.getFile()).text());
  } catch {
    try {
      mapping = JSON.parse(localStorage.getItem(`game-controls:${gameId}`));
    } catch {
      // Input still works when persistent storage is unavailable.
    }
  }
  // A remap while the first read was in flight wins over the old file.
  if (presets.has(gameId)) return;
  const valid = mapping && typeof mapping === 'object' && !Array.isArray(mapping)
    && Object.values(mapping).every((value) => typeof value === 'string');
  if (valid) publish(gameId, mapping);
  else presets.set(gameId, undefined);
}

async function writeMapping(gameId, mapping) {
  const data = JSON.stringify(mapping);
  try {
    const file = await getFile(gameId, true);
    const writable = await file.createWritable();
    await writable.write(data);
    await writable.close();
  } catch {
    try {
      localStorage.setItem(`game-controls:${gameId}`, data);
    } catch {
      // Keep the session mapping even when browser storage is blocked.
    }
  }
}

export default function useInputMapping(gameId, defaults = {}) {
  const subscribe = useCallback((notify) => {
    if (!subscribers.has(gameId)) subscribers.set(gameId, new Set());
    const set = subscribers.get(gameId);
    set.add(notify);
    return () => {
      set.delete(notify);
      if (!set.size) subscribers.delete(gameId);
    };
  }, [gameId]);
  const saved = useSyncExternalStore(subscribe, () => presets.get(gameId), () => undefined);
  // Some games pass fresh literal defaults on every render. Storage access is
  // keyed only by game ID, and Help and Settings share the same subscription.
  useEffect(() => {
    if (presets.has(gameId) || pendingReads.has(gameId)) return;
    pendingReads.set(gameId, readMapping(gameId).finally(() => pendingReads.delete(gameId)));
  }, [gameId]);
  const defaultKeys = JSON.stringify(defaults);
  const mapping = useMemo(() => ({ ...JSON.parse(defaultKeys), ...saved }), [defaultKeys, saved]);
  const setKey = useCallback((action, key) => {
    const conflict = Object.keys(mapping).find((a) => a !== action && comparable(mapping[a]) === comparable(key));
    const next = { ...presets.get(gameId), [action]: key };
    if (conflict) next[conflict] = mapping[action];
    publish(gameId, next);
    const previous = pendingWrites.get(gameId) ?? Promise.resolve();
    const current = previous.then(() => writeMapping(gameId, next));
    pendingWrites.set(gameId, current);
    current.finally(() => {
      if (pendingWrites.get(gameId) === current) pendingWrites.delete(gameId);
    });
    return conflict ?? null;
  }, [gameId, mapping]);

  return [mapping, setKey];
}
