"use client";

import { useState, useEffect, useCallback, useRef } from 'react';

// One queue per file, including rapid close/reopen. An older writer must never
// finish after a newer save and replace it with stale game progress.
const writes = new Map();

export default function useOPFSJson(name, initialValue) {
  const [state, setState] = useState(null);
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    const token = generation.current;
    const load = async () => {
      let value;
      try {
        await writes.get(name);
        const root = await navigator.storage?.getDirectory?.();
        if (root) {
          const handle = await root.getFileHandle(name);
          const file = await handle.getFile();
          value = JSON.parse(await file.text());
        }
      } catch {
        // Leave unreadable saves intact. A read must never overwrite them.
      }
      if (active && token === generation.current) setState({ name, value });
    };
    void load();
    return () => { active = false; };
  }, [name]);

  const save = useCallback((value) => {
    generation.current++;
    setState({ name, value });
    const write = async () => {
      try {
        const root = await navigator.storage?.getDirectory?.();
        if (!root) return false;
        const handle = await root.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(JSON.stringify(value));
        await writable.close();
        return true;
      } catch {
        return false;
      }
    };
    const pending = (writes.get(name) || Promise.resolve()).then(write);
    writes.set(name, pending);
    return pending.finally(() => {
      if (writes.get(name) === pending) writes.delete(name);
    });
  }, [name]);

  // Keep a stable fallback even when a caller passes an object literal.
  const defaults = useRef({ name, initialValue });
  if (defaults.current.name !== name) defaults.current = { name, initialValue };
  const ready = state?.name === name;
  return [(ready && state.value != null) ? state.value : defaults.current.initialValue, save, ready];
}
