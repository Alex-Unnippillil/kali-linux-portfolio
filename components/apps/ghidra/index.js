import lab from '../Simulation.module.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import PseudoDisasmViewer from './PseudoDisasmViewer';
import FunctionTree from './FunctionTree';
import CallGraph from './CallGraph';
import ImportAnnotate from './ImportAnnotate';
import sample from '../../../public/demo-data/ghidra/disassembly.json';
import stringTable from '../../../public/demo-data/ghidra/strings.json';

// This simulation renders bundled examples. It needs neither a hosted
// Ghidra binary nor permission to compile WASM when opening the window.
const functions = sample.functions;
const strings = stringTable.strings;
const funcMap = Object.fromEntries(functions.map((func) => [func.name, func]));
const xrefs = {};
for (const func of functions) {
  for (const target of func.calls) (xrefs[target] ??= []).push(func.name);
}

// S6: Interactive control flow graph with accessible labelling
function ControlFlowGraph({ blocks, selected, onSelect, prefersReducedMotion }) {
  return (
    <svg
      role="group"
      aria-label="Control flow graph"
      viewBox="0 0 300 120"
      className="w-full h-full bg-black"
    >
      {blocks.map((b) =>
        b.edges.map((e) => {
          const t = blocks.find((blk) => blk.id === e);
          return (
            <line
              key={`${b.id}-${t.id}`}
              x1={b.x + 40}
              y1={b.y}
              x2={t.x}
              y2={t.y}
              stroke="#9ca3af"
            />
          );
        })
      )}
      {blocks.map((b) => (
        <g key={b.id} role="button" tabIndex={0} aria-label={b.label} aria-pressed={selected === b.id}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(b.id); }
          }} onClick={() => onSelect(b.id)} className="cursor-pointer">
          <rect
            x={b.x - 30}
            y={b.y - 20}
            width={60}
            height={40}
            className={`${
              selected === b.id ? 'fill-yellow-600' : 'fill-gray-700'
            } stroke-gray-400 ${
              prefersReducedMotion ? '' : 'transition-colors duration-300'
            }`}
          />
          <text
            x={b.x}
            y={b.y + 5}
            textAnchor="middle"
            className="fill-white text-sm"
          >
            {b.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function GhidraApp() {
  const [engine, setEngine] = useState('ghidra');
  const [selected, setSelected] = useState(functions[0]?.name ?? null);
  const [block, setBlock] = useState(null);
  const [hexMap, setHexMap] = useState({});
  const [engineError, setEngineError] = useState('');
  const [enginePending, setEnginePending] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const decompileRef = useRef(null);
  const hexRef = useRef(null);
  const syncing = useRef(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const hexWorkerRef = useRef(null);
  const symbolSearch = useRef(null);
  const stringSearch = useRef(null);
  const [query, setQuery] = useState('');
  const [funcNotes, setFuncNotes] = useState({});
  const [selectedString, setSelectedString] = useState(strings[0]?.id ?? null);
  const [stringNotes, setStringNotes] = useState({});
  const [stringQuery, setStringQuery] = useState('');
  const [lineNotes, setLineNotes] = useState({});
  const capstoneRef = useRef(null);
  const [instructions, setInstructions] = useState([]);
  const [arch, setArch] = useState('x86');
  const ensureCapstone = useCallback(async () => {
    if (capstoneRef.current) return capstoneRef.current;
    const mod = await import('capstone-wasm');
    await mod.loadCapstone();
    capstoneRef.current = mod;
    return mod;
  }, []);

  const handleDrop = useCallback(
    async (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const { Capstone, Const } = await ensureCapstone();
      const [archConst, modeConst] =
        arch === 'arm'
          ? [Const.ARCH_ARM, Const.MODE_ARM]
          : [Const.ARCH_X86, Const.MODE_32];
      const cs = new Capstone(archConst, modeConst);
      const start = performance.now();
      const insns = cs.disasm(bytes, { address: 0x1000 });
      cs.close();
      const end = performance.now();
      if (end - start <= 100) {
        setInstructions(insns);
      } else {
        setInstructions(insns);
      }
    },
    [arch, ensureCapstone]
  );

  const switchEngine = async () => {
    if (engine === 'capstone') {
      setEngine('ghidra');
      return;
    }
    setEnginePending(true);
    try {
      await ensureCapstone();
      setEngineError('');
      setEngine('capstone');
    } catch {
      setEngineError('The optional WebAssembly engine is unavailable. You can still explore the local example.');
    } finally {
      setEnginePending(false);
    }
  };

  // S2: Respect reduced motion preference
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e) => setPrefersReducedMotion(e.matches);
    handler(mq);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // S3: Offload hex generation to worker only when needed
  useEffect(() => {
    if (typeof window !== 'undefined' && typeof Worker === 'function') {
      hexWorkerRef.current = new Worker(new URL('./hexWorker.js', import.meta.url));
      hexWorkerRef.current.onmessage = (e) => {
        setHexMap((m) => ({ ...m, [e.data.id]: e.data.hex }));
      };
      return () => hexWorkerRef.current?.terminate();
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!selected) return;
    const func = funcMap[selected];
    if (func && !hexMap[func.name]) {
      if (!hexWorkerRef.current) {
        const hex = Array.from(new TextEncoder().encode(func.code.join('\n')), (b) => b.toString(16).padStart(2, '0')).join(' ');
        setHexMap((prev) => ({ ...prev, [func.name]: hex }));
        return;
      }
      hexWorkerRef.current.postMessage({
        id: func.name,
        code: func.code.join('\n'),
      });
    }
  }, [selected, hexMap]);

  // S4: Announce selected function changes via live region
  useEffect(() => {
    if (selected) {
      setBlock(null);
      setLiveMessage(`Selected function ${selected}`);
    }
  }, [selected]);

  // S5: Synchronize scrolling between decompile and hex panes
  useEffect(() => {
    const d = decompileRef.current;
    const h = hexRef.current;
    if (!d || !h) return;
    let frame;
    const sync = (source, target) => {
      if (syncing.current) return;
      syncing.current = true;
      frame = requestAnimationFrame(() => {
        target.scrollTop = source.scrollTop;
        syncing.current = false;
      });
    };
    const onD = () => sync(d, h);
    const onH = () => sync(h, d);
    d.addEventListener('scroll', onD);
    h.addEventListener('scroll', onH);
    return () => {
      cancelAnimationFrame(frame);
      syncing.current = false;
      d.removeEventListener('scroll', onD);
      h.removeEventListener('scroll', onH);
    };
  }, [engine]);

  if (engine === 'capstone') {
    return (
      <div
        className="w-full h-full flex flex-col bg-gray-900 text-gray-100"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => handleDrop(e).catch(() => setEngineError('The local file could not be read.'))}
      >
        <div className="p-2 flex space-x-2">
          <button
            onClick={switchEngine}
            className="px-2 py-1 bg-gray-700 rounded"
          >
            Use Ghidra
          </button>
          <select
            aria-label="Architecture"
            value={arch}
            onChange={(e) => setArch(e.target.value)}
            className="text-black rounded"
          >
            <option value="x86">x86</option>
            <option value="arm">ARM</option>
          </select>
        </div>
        {engineError && <p role="alert">{engineError}</p>}
        {instructions.length === 0 ? (
          <div className="flex-1 flex items-center justify-center m-2 border-2 border-dashed border-gray-600">
            Drop a binary file here
          </div>
        ) : (
          <pre className="flex-1 overflow-auto p-2 whitespace-pre">
            {instructions
              .map(
                (i) =>
                  `${i.address.toString(16).padStart(8, '0')}: ${Array.from(i.bytes)
                    .map((b) => b.toString(16).padStart(2, '0'))
                    .join(' ')}\t${i.mnemonic} ${i.opStr}`
              )
              .join('\n')}
          </pre>
        )}
      </div>
    );
  }

  const currentFunc = funcMap[selected] || { code: [], blocks: [], calls: [] };
  const filteredFunctions = functions.filter((f) =>
    f.name.toLowerCase().includes(query.toLowerCase())
  );
  const filteredStrings = strings.filter((s) =>
    s.value.toLowerCase().includes(stringQuery.toLowerCase())
  );

  return (
    <div className={`${lab.lab} ${lab.forms} flex h-full w-full flex-col overflow-auto text-gray-100 [&>*]:shrink-0`}>
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <span className="text-sm text-sky-200">Offline example · Select a function to inspect its code and references.</span>
        {engineError && <p role="status">{engineError}</p>}
        <button
          disabled={enginePending}
          onClick={switchEngine}
          className="px-2 py-1 bg-gray-700 rounded"
        >
          {enginePending ? 'Loading…' : 'Use Capstone'}
        </button>
      </div>
      <div className="border-y border-sky-300/20 bg-slate-800/60 p-3">
        <ImportAnnotate />
      </div>
      <div className="grid auto-rows-[14rem] grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))]">
        <div className="border-b md:border-b-0 md:border-r border-gray-700 overflow-auto min-h-0 last:border-b-0 md:last:border-r-0">
          <div className="p-2">
            <input
              type="text"
              ref={symbolSearch}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search symbols"
              placeholder="Search symbols"
              className="w-full mb-2 p-1 rounded text-black"
            />
          </div>
          {query ? (
            <ul className="p-2 text-sm space-y-1">
              {!filteredFunctions.length && (
                <li className="space-y-2">
                  <p role="status">No matching symbols.</p>
                  <button type="button" className={lab.action} onClick={() => {
                    setQuery('');
                    symbolSearch.current?.focus();
                  }}>Clear symbol search</button>
                </li>
              )}
              {filteredFunctions.map((f) => (
                <li key={f.name}>
                  <button
                    onClick={() => setSelected(f.name)}
                    className={`text-left w-full ${selected === f.name ? 'font-bold' : ''}`}
                  >
                    {f.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <FunctionTree functions={functions} onSelect={setSelected} selected={selected} />
          )}
        </div>
        <div className="border-b md:border-b-0 md:border-r border-gray-700 min-h-0 last:border-b-0 md:last:border-r-0">
          <ControlFlowGraph
            blocks={currentFunc.blocks}
            selected={block}
            onSelect={setBlock}
            prefersReducedMotion={prefersReducedMotion}
          />
        </div>
        {/* S7: ARIA-labelled panes for decompiled and hex views with cross-reference jumps */}
        <pre
          ref={decompileRef}
          aria-label="Decompiled code"
          className="overflow-auto p-2 whitespace-pre-wrap border-b md:border-b-0 md:border-r border-gray-700 min-h-0 last:border-b-0 md:last:border-r-0"
        >
          {currentFunc.code.map((line, idx) => {
            const m = line.match(/call\s+(\w+)/);
            let codeElem;
            if (m && funcMap[m[1]]) {
              const target = m[1];
              codeElem = (
                <div
                  onClick={() => setSelected(target)}
                  className="cursor-pointer text-blue-400 hover:underline"
                >
                  {line}
                </div>
              );
            } else {
              codeElem = <div>{line}</div>;
            }
            const note = lineNotes[selected]?.[idx] || '';
            return (
              <div key={idx} className="flex items-start">
                <div className="flex-1">{codeElem}</div>
                <input
                  value={note}
                  onChange={(e) =>
                    setLineNotes({
                      ...lineNotes,
                      [selected]: {
                        ...(lineNotes[selected] || {}),
                        [idx]: e.target.value,
                      },
                    })
                  }
                  aria-label={`Note for line ${idx + 1}`}
                  placeholder="note"
                  className="ml-2 w-24 text-xs text-black rounded"
                />
              </div>
            );
          })}
          {(xrefs[selected] || []).length > 0 && (
            <div className="mt-2 text-xs">
              XREFS:
              {xrefs[selected].map((xr) => (
                <button
                  key={xr}
                  onClick={() => setSelected(xr)}
                  className="ml-2 underline text-blue-400"
                >
                  {xr}
                </button>
              ))}
            </div>
          )}
        </pre>
        <pre
          ref={hexRef}
          aria-label="Hexadecimal representation"
          className="overflow-auto p-2 whitespace-pre-wrap border-b md:border-b-0 border-gray-700 min-h-0 last:border-b-0 md:last:border-r-0"
        >
          {hexMap[selected] || ''}
        </pre>
      </div>
      <PseudoDisasmViewer />
      <div className="h-48 border-t border-gray-700">
        <CallGraph
          func={currentFunc}
          callers={xrefs[selected] || []}
          onSelect={setSelected}
        />
      </div>
      <div className="border-t border-gray-700 p-2">
        <label className="block text-sm mb-1">
          Notes for {selected || 'function'}
        </label>
        <textarea
          aria-label="Function notes"
          value={funcNotes[selected] || ''}
          onChange={(e) =>
            setFuncNotes({ ...funcNotes, [selected]: e.target.value })
          }
          className="w-full h-16 p-1 rounded text-black"
        />
      </div>
      <div className={`${lab.columns} border-t border-gray-700`}>
        <div className="overflow-auto p-2 border-b md:border-b-0 md:border-r border-gray-700 min-h-0">
          <input
            type="text"
            ref={stringSearch}
            value={stringQuery}
            onChange={(e) => setStringQuery(e.target.value)}
            aria-label="Search strings"
            placeholder="Search strings"
            className="w-full mb-2 p-1 rounded text-black"
          />
          <ul className="text-sm space-y-1">
            {stringQuery && !filteredStrings.length && (
              <li className="space-y-2">
                <p role="status">No matching strings.</p>
                <button type="button" className={lab.action} onClick={() => {
                  setStringQuery('');
                  stringSearch.current?.focus();
                }}>Clear string search</button>
              </li>
            )}
            {filteredStrings.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => setSelectedString(s.id)}
                  className={`text-left w-full ${
                    selectedString === s.id ? 'font-bold' : ''
                  }`}
                >
                  {s.value}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-2">
          <label className="block text-sm mb-1">
            Notes for {
              strings.find((s) => s.id === selectedString)?.value || 'string'
            }
          </label>
          <textarea
            aria-label="String notes"
            value={stringNotes[selectedString] || ''}
            onChange={(e) =>
              setStringNotes({
                ...stringNotes,
                [selectedString]: e.target.value,
              })
            }
            className="w-full h-full p-1 rounded text-black"
          />
        </div>
      </div>
      {/* S8: Hidden live region for assistive tech announcements */}
      <div aria-live="polite" role="status" className="sr-only">
        {liveMessage}
      </div>
    </div>
  );
}
