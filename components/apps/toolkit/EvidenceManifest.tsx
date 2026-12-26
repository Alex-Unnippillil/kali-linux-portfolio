import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EvidenceInput, exceedsLimit, manifestLimit } from './EvidenceInput';
import s from './Toolkit.module.css';
import e from './Evidence.module.css';
import { downloadReport } from './downloadReport';

type LocalFile = Pick<File, 'name' | 'size' | 'arrayBuffer'>;
type Entry = { name: string; expected: string };
type Result = {
  name: string;
  expected?: string;
  actual?: string;
  state: 'Matched' | 'Mismatch' | 'Missing file' | 'Not listed' | 'Read failed';
};

const sampleText = [
  'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  notes.txt',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 *empty.bin',
].join('\n');
const sampleFiles: LocalFile[] = [
  { name: 'notes.txt', size: 3, arrayBuffer: async () => new Uint8Array([97, 98, 99]).buffer },
  { name: 'empty.bin', size: 0, arrayBuffer: async () => new ArrayBuffer(0) },
];
const mib = 1024 * 1024;

// Compare exact basenames only. Names never become filesystem paths or URLs.
function validName(name: string) {
  return !!name.trim() && name !== '.' && name !== '..' && !/^[a-z]:/i.test(name) &&
    !/[/\\\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name);
}

function parseManifest(text: string) {
  const entries: Entry[] = [];
  const names = new Set<string>();
  if (exceedsLimit(text, manifestLimit)) return { entries, error: 'The manifest exceeds 64 KiB.' };
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const match = /^([a-f0-9]{64}) [ *](.+)$/i.exec(line);
    const at = 'Line ' + (index + 1);
    if (!match) return { entries, error: at + ' needs a SHA-256 digest, two spaces or a space and *, then a file name.' };
    const [, digest, name] = match;
    if (!validName(name)) return { entries, error: at + ' needs a plain file name without a path or control characters.' };
    if (names.has(name)) return { entries, error: at + ' repeats a file name.' };
    if (entries.length >= 50) return { entries, error: 'Use no more than 50 manifest entries.' };
    names.add(name);
    entries.push({ name, expected: digest.toLowerCase() });
  }
  return { entries, error: '' };
}

function validateSelection(files: LocalFile[]) {
  if (files.length > 50) return 'Select up to 50 files.';
  if (files.some(file => !validName(file.name))) return 'Only plain file names are supported.';
  if (new Set(files.map(file => file.name)).size !== files.length) return 'Selected files must have distinct names.';
  if (files.some(file => file.size > 20 * mib)) return 'Choose files of 20 MiB or smaller.';
  if (files.reduce((sum, file) => sum + file.size, 0) > 100 * mib) return 'The selection exceeds 100 MiB.';
  return '';
}

function ResultRow({ item }: { item: Result }) {
  return (
    <details className={e.result}>
      <summary>
        <bdi>{item.name}</bdi>
        <strong className={item.state === 'Matched' ? s.good : s.warn}>{item.state}</strong>
      </summary>
      {item.expected && <p>Expected <span className={s.mono}>{item.expected}</span></p>}
      {item.actual && <p>Calculated <span className={s.mono}>{item.actual}</span></p>}
      {item.state === 'Not listed' && <p>This file is absent from the manifest. Its contents were not read.</p>}
      {item.state === 'Missing file' && <p>Select this file alongside the other listed files.</p>}
      {item.state === 'Read failed' && <p>Select the file again and retry verification.</p>}
    </details>
  );
}

export function ChecksumManifest() {
  const [text, setText] = useState(sampleText);
  const [files, setFiles] = useState(sampleFiles);
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const run = useRef(0);
  const [saveError, setSaveError] = useState(false);
  const manifest = useMemo(() => parseManifest(text), [text]);
  const problem = error || manifest.error || validateSelection(files);
  const matches = results.filter(item => item.state === 'Matched').length;
  const issues = results.length - matches;
  const disabled = running || reading;
  useEffect(() => () => { run.current++; }, []);

  const reset = () => {
    setSaveError(false);
    setResults([]);
    setMessage('');
    setError('');
  };
  const replace = (sample: boolean) => {
    reset();
    setFiles(sample ? sampleFiles : []);
    setText(sample ? sampleText : '');
    if (input.current) input.current.value = '';
  };

  const verify = async () => {
    if (disabled || problem || !manifest.entries.length || !files.length) return;
    reset();
    if (!globalThis.crypto?.subtle) {
      setError('Web Crypto is unavailable. Use a secure browser context.');
      return;
    }
    const token = ++run.current;
    setRunning(true);
    const pending = new Map(files.map(file => [file.name, file]));
    const rows: Result[] = [];
    for (const entry of manifest.entries) {
      const file = pending.get(entry.name);
      if (!file) {
        rows.push({ ...entry, state: 'Missing file' });
      } else {
        pending.delete(entry.name);
        try {
          const bytes = await file.arrayBuffer();
          if (token !== run.current) return;
          const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
          const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
          rows.push({ ...entry, actual, state: actual === entry.expected ? 'Matched' : 'Mismatch' });
        } catch {
          rows.push({ ...entry, state: 'Read failed' });
        }
      }
      if (token !== run.current) return;
      setResults([...rows]);
    }
    for (const name of pending.keys()) rows.push({ name, state: 'Not listed' });
    setResults(rows);
    setRunning(false);
  };

  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <EvidenceInput kind="manifest" disabled={disabled} setReading={setReading}
          onError={value => { reset(); setError(value); }}
          onLoad={value => { reset(); setText(value); if (files === sampleFiles) setFiles([]); }} />
        <label>Manifest text
          <textarea rows={4} aria-label="Manifest text" spellCheck={false} disabled={disabled} value={text}
            onChange={event => { reset(); setText(event.target.value); }} />
        </label>
        <p className={s.muted}>Use sha256sum text or binary markers with plain file names. Up to 64 KiB and 50 entries.</p>
        <label>Files to verify
          <input type="file" ref={input} multiple aria-label="Files to verify" disabled={disabled}
            onChange={event => { reset(); setFiles(Array.from(event.target.files || [])); }} />
        </label>
        <p className={s.muted}>Up to 50 files, 20 MiB each and 100 MiB total.</p>
        <div className={s.actions}>
          <button type="button" onClick={() => replace(true)} disabled={disabled}>Load sample</button>
          <button type="button" onClick={() => replace(false)} disabled={disabled}>Clear all</button>
        </div>
      </section>
      <section className={s.panel} data-result>
        <div className={s.toolbar}>
          <h2>{manifest.entries.length} listed</h2>
          <span className={s.badge}>{files.length} {files === sampleFiles ? 'sample files' : 'selected'}</span>
        </div>
        {problem && <p className={s.warn} role="alert">{problem}</p>}
        {!problem && (!manifest.entries.length || !files.length) && <p>Provide a manifest and select local files to compare.</p>}
        <div className={s.actions}>
          <button type="button" className={s.primary} disabled={disabled || !!problem || !manifest.entries.length || !files.length}
            onClick={verify}>Verify files</button>
          {!disabled && results.length > 0 && <button type="button" onClick={() => {
            try {
              const report = {
                algorithm: 'SHA-256', matched: matches, issues,
                files: results.map(({ name, state }) => ({ name, state })),
              };
              downloadReport('verification-report.json', JSON.stringify(report, null, 2), 'application/json');
              setSaveError(false);
            } catch { setSaveError(true); }
          }}>Save verification report</button>}
          {running && <button type="button" onClick={() => {
            run.current++;
            setRunning(false);
            setResults([]);
            setMessage('Verification cancelled.');
          }}>Cancel</button>}
        </div>
        {running && <progress aria-label="Verification progress" value={results.length} max={manifest.entries.length} />}
        {!running && results.length > 0 && <p className={s.muted}>The report includes plain file names and outcomes only.</p>}
        {saveError && <p role="alert" className={s.warn}>The report could not be downloaded. Keep this window open and retry.</p>}
        <p aria-live="polite" className={results.length ? s.metric : s.muted}>
          {running ? results.length + ' of ' + manifest.entries.length + ' checked'
            : results.length ? matches + ' matched · ' + issues + (issues === 1 ? ' issue' : ' issues')
              : message || 'Files are paired by exact name. Unlisted files are skipped.'}
        </p>
        {results.length > 0 ? (
          <div className={e.results}>
            {results.map(item => <ResultRow item={item} key={item.name} />)}
          </div>
        ) : !!files.length && !problem && (
          <ul className={s.list}>
            {files.slice(0, 5).map(file => (
              <li key={file.name} className={s.toolbar}><bdi>{file.name}</bdi><span className={s.muted}>{file.size.toLocaleString('en-US')} B</span></li>
            ))}
            {files.length > 5 && <li>And {files.length - 5} more</li>}
          </ul>
        )}
      </section>
    </div>
  );
}
