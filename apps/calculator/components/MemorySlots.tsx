'use client';
import { useState } from 'react';
import { evaluateValue, tokenize } from '../main';
import { useVariables } from '../state';

export default function MemorySlots() {
  const [vars, setVars] = useVariables();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const insertAtCursor = (text: string) => {
    const display = document.getElementById('display') as HTMLInputElement | null;
    if (!display) return;
    const start = display.selectionStart ?? display.value.length;
    const end = display.selectionEnd ?? display.value.length;
    display.value = display.value.slice(0, start) + text + display.value.slice(end);
    const pos = start + text.length;
    display.selectionStart = display.selectionEnd = pos;
    display.dispatchEvent(new Event('input', { bubbles: true }));
    display.focus();
  };

  const handleStore = (n: string) => {
    const display = document.getElementById('display') as HTMLInputElement | null;
    if (!display) return;
    try {
      if (!/^[a-z]+$/i.test(n) || /^(ans|pi|e|mod)$/i.test(n) || tokenize(n)[0]?.type !== 'id') {
        setError('Use a letter name such as total. Avoid constants and number digits.');
        return;
      }
      const value = String(evaluateValue(display.value, vars));
      setVars((prev) => ({ ...prev, [n]: value }));
      setName('');
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Enter an expression to store.');
    }
  };

  const handleInsert = (n: string) => insertAtCursor(n);

  const handleDelete = (n: string) => {
    const copy = { ...vars };
    delete copy[n];
    setVars(copy);
  };

  return (
    <div className="memory-slots space-y-3 rounded-2xl border border-white/5 bg-[#15171d] p-4 text-sm text-slate-200 shadow-inner">
      <h3 className="font-semibold">Saved variables</h3>
      <div className="memory-form flex items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="total"
          aria-label="variable name"
          className="w-20 flex-1 rounded-lg border border-white/10 bg-[#0f1117] px-3 py-2 text-sm font-semibold tracking-wide text-slate-100 placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none focus:ring-2 focus:ring-[#f97316]"
        />
        <button
          type="button"
          onClick={() => handleStore(name.trim())}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-200 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316] focus-visible:ring-offset-2 focus-visible:ring-offset-[#15171d]"
        >
          Store
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
      <div className="memory-list max-h-44 space-y-2 overflow-y-auto pr-1">
        {Object.entries(vars).map(([n, v]) => (
          <div key={n} className="memory-item flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
            <button
              type="button"
              onClick={() => handleInsert(n)}
              className="min-w-0 truncate rounded-lg bg-sky-400/15 px-2 py-1 text-sm font-semibold text-sky-200"
            >
              {n}
            </button>
            <span className="value flex-1 truncate font-mono text-slate-100">{v}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStore(n)}
                aria-label={`store ${n}`}
                className="rounded-full bg-[#2a2d35] px-2 py-1 text-xs font-semibold text-slate-200 transition hover:bg-[#343842]"
              >
                ↲
              </button>
              <button
                type="button"
                onClick={() => handleDelete(n)}
                aria-label={`delete ${n}`}
                className="rounded-full bg-[#2a2d35] px-2 py-1 text-xs font-semibold text-[#f97316] transition hover:bg-[#3d1e0a]"
              >
                ×
              </button>
            </div>
          </div>
        ))}
        {Object.keys(vars).length === 0 && (
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">
            Memory is empty
          </p>
        )}
      </div>
    </div>
  );
}
