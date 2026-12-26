import React, { useState, useRef, useEffect } from 'react';

import { copyToClipboard } from '../../../utils/clipboard';

const algorithms = [
  'MD5',
  'SHA-1',
  'SHA-256',
  'SHA-384',
  'SHA-512',
  'SHA3-256',
  'SHA3-512',
  'BLAKE3',
  'CRC32',
];

const HashConverter = () => {
  const workerRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState({});
  const [fileName, setFileName] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const version = useRef(0);

  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  const stop = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setBusy(false);
  };

  const handleFiles = (files) => {
    const file = files?.[0];
    if (!file) return;
    stop();
    version.current++;
    setFileName(file.name);
    setResults({});
    setProgress(0);
    setNotice('');
    setBusy(true);
    const fail = () => {
      stop();
      setNotice('Unable to process this file in the browser. Select a file to retry.');
    };
    try {
      // Each replacement owns a different worker, so an old result can never
      // be displayed beneath the new filename. Do no work before selection.
      const worker = new Worker(
        new URL('../../../workers/hash-worker.ts', import.meta.url),
      );
      workerRef.current = worker;
      worker.onerror = worker.onmessageerror = () => {
        if (workerRef.current === worker) fail();
      };
      worker.onmessage = ({ data }) => {
        if (workerRef.current !== worker) return;
        const { type, loaded, total, results } = data;
        if (type === 'progress') {
          setProgress(total ? loaded / total : 0);
        } else if (type === 'result') {
          setResults(results);
          stop();
          setNotice('Checksums ready.');
        } else fail();
      };
      worker.postMessage({ file, algorithms });
    } catch {
      fail();
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const onChange = (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const preventDefault = (e) => e.preventDefault();

  const copy = async (algorithm) => {
    const id = ++version.current;
    const ok = await copyToClipboard(results[algorithm]);
    if (id === version.current) setNotice(ok ? `Copied ${algorithm}.` : 'Copy unavailable. Select a checksum to copy manually.');
  };

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 text-white p-3 flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-sky-200">Hash Converter</h2>
      <div
        onDragOver={preventDefault}
        onDrop={onDrop}
        className="border-2 border-dashed border-slate-500 p-4 text-center rounded-xl [overflow-wrap:anywhere] focus-within:border-sky-300"
      >
        <input
          id="hash-file-input"
          type="file"
          className="sr-only" aria-label="Choose a local file"
          onChange={onChange}
        />
        <label htmlFor="hash-file-input" className="cursor-pointer block">
          {fileName ? `File: ${fileName}` : 'Drag & drop a file or click to select'}
        </label>
      </div>
      {busy && (
        <div className="flex items-center gap-2">
          <progress className="min-w-0 flex-1" aria-label="File progress" value={progress} max="1" />
          <button className="rounded-lg bg-slate-700 px-3 py-2" onClick={() => { stop(); setNotice('Canceled.'); }}>Cancel</button>
        </div>
      )}
      <p role="status" className="text-sm text-sky-100">{notice}</p>
      {Object.keys(results).length > 0 && (
        <div className="flex flex-col gap-2">
          {algorithms.map(
            (alg) =>
              results[alg] && (
                <div key={alg} className="flex items-center gap-2">
                  <span className="w-24 shrink-0">{alg}</span>
                  <input
                    aria-label={alg}
                    className="min-w-0 flex-1 rounded-lg bg-slate-950 p-2 font-mono text-slate-100"
                    value={results[alg]}
                    readOnly
                  />
                  <button
                    className="rounded-lg bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600"
                    aria-label={`Copy ${alg}`}
                    onClick={() => copy(alg)}
                  >
                    Copy
                  </button>
                </div>
              ),
          )}
        </div>
      )}
    </div>
  );
};

export default HashConverter;

