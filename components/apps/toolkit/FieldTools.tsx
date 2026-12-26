import React, { useEffect, useMemo, useRef, useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import {
  convertText,
  encodings,
  hexByte,
  identify,
  readCase,
  type Encoding,
  type Note,
  type Report,
} from './fieldData';
import s from './Toolkit.module.css';
import f from './FieldTools.module.css';
import { downloadReport } from './downloadReport';

const header = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 2, 128, 0, 0, 1, 104, 8, 2, 0, 0, 0, 32,
  11, 1,
]);
const example = { bytes: header, name: 'example.png', size: header.length };

export function FileSignature() {
  const [item, setItem] = useState(example);
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const { format, size, matches, explanation, pattern, partial } = identify(item.bytes, item.name);
  const load = async (file?: File) => {
    const revision = ++request.current;
    if (!file) {
      if (picker.current) picker.current.value = '';
      setItem(example);
      setMessage('');
      return;
    }
    setMessage('Reading header…');
    try {
      const bytes = new Uint8Array(await file.slice(0, 256).arrayBuffer());
      if (revision !== request.current) return;
      setItem({ name: file.name, size: file.size, bytes });
      setMessage(bytes.length ? '' : 'This file is empty.');
    } catch {
      if (revision === request.current)
        setMessage('Could not read this file. The previous result is still displayed.');
    }
  };
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <div className={s.toolbar}>
          <h2>File header</h2>
          {item !== example && (
            <button type="button" onClick={() => load()}>
              Use sample
            </button>
          )}
        </div>
        <label>
          Choose a file
          <input aria-label="Choose a file"
            type="file"
            ref={picker}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file);
            }}
          />
        </label>
        <div className={s.stack} role="status">
          {message && <p className={s.warn}>{message}</p>}
          <p>
            {item.name} · {item === example ? 'Sample header' : item.size.toLocaleString('en-US') + ' bytes'}
          </p>
          <p className={s.metric}>{format}</p>
          <p className={matches === false ? s.warn : s.muted}>
            {matches === null
              ? size
                ? 'No extension to compare.'
                : 'No recognized prefix in this header.'
              : matches
                ? 'Extension consistent with the signature.'
                : 'Unusual extension for this signature. Review the original source.'}
          </p>
        </div>
        <p className={s.note}>
          Only the prefix is read. This check cannot establish file safety or distinguish all ZIP-based
          formats.
        </p>
        <details>
          <summary>Supported signatures</summary>
          <p className={s.muted}>
            PNG, JPEG, GIF, WebP, TIFF, PDF, ZIP, Gzip, 7-Zip, WAV, FLAC, Ogg, SQLite, PCAP, PCAPNG and ELF.
          </p>
        </details>
      </section>
      <section className={s.panel} data-result="">
        <div className={s.toolbar}>
          <h2>Byte preview</h2>
          <span className={s.badge}>{item.bytes.length} bytes</span>
        </div>
        <div className={s.note}>
          <strong className={size ? s.good : s.warn}>
            {size ? 'Recognized prefix' : partial ? 'Uncertain · Incomplete prefix' : 'Uncertain · No match'}
          </strong>
          <p>{explanation}</p>
        </div>
        <div className={f.hex} role="region" aria-label="Hexadecimal bytes and ASCII" tabIndex={0}>
          <div>
            <span>Offset</span>
            <span>Hexadecimal</span>
            <span>ASCII</span>
          </div>
          {Array.from({ length: Math.ceil(item.bytes.length / 8) }, (_, i) => {
            const row = Array.from(item.bytes.slice(i * 8, i * 8 + 8));
            return (
              <div key={i}>
                <span>{(i * 8).toString(16).toUpperCase().padStart(4, '0')}</span>
                <span>
                  {row.map((n, j) => (
                    <span key={j} className={i * 8 + j < size && pattern[(i * 8 + j) * 2] !== '.' ? f.signature : undefined}>
                      {hexByte(n)}{' '}
                    </span>
                  ))}
                </span>
                <span>{row.map((n) => (n >= 32 && n <= 126 ? String.fromCharCode(n) : '·')).join('')}</span>
              </div>
            );
          })}
        </div>
        <p className={s.muted}>
          Offsets are hexadecimal. {size ? 'Fixed markers in the first ' + size + ' bytes are highlighted. ' : ''}Dots stand
          for non-printable bytes.
        </p>
      </section>
    </div>
  );
}

export function TextFormats() {
  const [input, setInput] = useState('Report 42 · review complete');
  const [from, setFrom] = useState<Encoding>('UTF-8 text');
  const [to, setTo] = useState<Encoding>('Base64');
  const [feedback, setFeedback] = useState('');
  const output = useRef<HTMLTextAreaElement>(null);
  const conversion = useMemo(() => {
    try {
      return { ...convertText(input, from, to), error: '' };
    } catch (e) {
      return { result: '', size: 0, matches: false, inputSize: 0, outputSize: 0, error: (e as Error).message };
    }
  }, [input, from, to]);
  const { result, error, size } = conversion;
  const options = encodings.map((enc) => <option key={enc}>{enc}</option>);
  const tooLong = result.length > 65536;
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>
          From
          <select
            value={from}
            onChange={(e) => {
              setFrom(e.target.value as Encoding);
              setFeedback('');
            }}
          >
            {options}
          </select>
        </label>
        <label>
          Input
          <textarea aria-label="Input"
            rows={7}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!error}
            placeholder="Paste text here"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setFeedback('');
            }}
          />
        </label>
        <div className={s.toolbar}>
          <button
            type="button"
            onClick={() => {
              setInput('');
              setFeedback('');
            }}
          >
            Clear
          </button>
          <button
            type="button"
            disabled={!!error || tooLong}
            onClick={() => {
              setInput(result);
              setFrom(to);
              setTo(from);
              setFeedback('');
            }}
          >
            Swap formats ⇄
          </button>
        </div>
        {error && (
          <p role="alert" className={s.warn}>
            {error}
          </p>
        )}
        {tooLong && <p className={s.muted}>This result exceeds the input limit for swapping.</p>}
      </section>
      <section className={s.panel} data-result="">
        <label>
          To
          <select
            value={to}
            onChange={(e) => {
              setTo(e.target.value as Encoding);
              setFeedback('');
            }}
          >
            {options}
          </select>
        </label>
        <label>
          Result
          <textarea aria-label="Result" rows={7} ref={output} value={result} readOnly spellCheck={false} />
        </label>
        <div className={s.toolbar}>
          {!error && <span className={s.muted}>{conversion.inputSize} input bytes · {conversion.outputSize} output bytes</span>}
          <button
            type="button"
            className={s.primary}
            disabled={!result}
            onClick={async () => {
              const copied = await copyToClipboard(result);
              if (output.current?.value !== result) return;
              if (!copied) output.current.select();
              setFeedback(copied ? 'Result copied.' : 'Result selected. Use the copy command.');
            }}
          >
            Copy result
          </button>
        </div>
        {!error && input && <p className={conversion.matches ? s.good : s.warn} aria-live="polite">
          {conversion.matches ? 'Round trip verified · ' + size + ' original bytes match' : 'Round trip differs'}
        </p>}
        <p role="status" className={s.muted}>
          {feedback || 'Output stays plain text. No content is opened or run.'}
        </p>
      </section>
    </div>
  );
}

const sample: Report = {
  name: 'Sample · Delayed backup',
  notes: [
    {
      time: '2026-01-14T08:10',
      kind: 'Observation',
      text: 'The overnight copy is missing from the retention calendar.',
    },
    {
      time: '2026-01-14T08:25',
      kind: 'Action',
      text: 'Checked the job history and confirmed a storage quota warning.',
    },
    {
      time: '2026-01-14T09:00',
      kind: 'Follow-up',
      text: 'Ask the storage owner to confirm the next restore point.',
    },
  ],
};
const newNote = (): Note => ({ time: new Date().toISOString().slice(0, 16), kind: 'Observation', text: '' });

function saveReport(report: Report, json: boolean) {
  const text = json
    ? JSON.stringify(report, null, 2)
    : [
        report.name,
        ...report.notes.map((n) => n.time.replace('T', ' ') + ' UTC · ' + n.kind + '\n' + n.text),
      ].join('\n\n');
  downloadReport(json ? 'case-notes.json' : 'handoff.txt', text, json ? 'application/json' : 'text/plain');
}

export function CaseNotes() {
  const [report, setReport] = useState(sample);
  const [draft, setDraft] = useState(newNote);
  const [edit, setEdit] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Report | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = useRef(sample);
  const input = useRef<HTMLTextAreaElement>(null);
  const importVersion = useRef(0);
  const hasEdits = useRef(false);
  hasEdits.current = report !== saved.current || !!draft.text.trim() || edit !== null;
  useEffect(() => {
    function beforeClose(event: Event) {
      if ((event as CustomEvent<{ id: string }>).detail?.id !== 'case-notes' || !hasEdits.current) return;
      event.preventDefault();
      importVersion.current++;
      setCloseError('');
      setClosing(true);
    }
    window.addEventListener('desktop-before-close', beforeClose);
    return () => window.removeEventListener('desktop-before-close', beforeClose);
  }, []);
  useEffect(() => {
    const node = dialog.current;
    if (closing && node && !node.open) {
      if (node.showModal) node.showModal();
      else node.setAttribute('open', '');
      node.querySelector('button')?.focus();
    }
  }, [closing]);
  const canAdd = report.notes.length < 100 || edit !== null;
  const ordered = report.notes
    .map((note, index) => ({ note, index }))
    .sort((a, b) => a.note.time.localeCompare(b.note.time));
  const cancel = () => {
    setDraft(newNote());
    setEdit(null);
    setRemoving(null);
  };
  const replace = (next: Report) => {
    saved.current = next;
    setReport(next);
    cancel();
    setPending(null);
    setMessage('');
    input.current?.focus();
  };
  const request = (next: Report) => {
    importVersion.current++;
    if (hasEdits.current) setPending(next);
    else replace(next);
  };
  const ask = async (file: File) => {
    const version = ++importVersion.current;
    setPending(null);
    setMessage('Reading case…');
    try {
      if (file.size > 1024 * 1024) throw Error();
      const next = readCase(await file.text());
      if (version !== importVersion.current) return;
      setMessage('');
      request(next);
    } catch {
      if (version !== importVersion.current) return;
      setMessage('Choose a valid Case Notes JSON file up to 1 MiB. Your current case is unchanged.');
    }
  };
  const save = (json: boolean) => {
    if (draft.text.trim() || edit !== null) {
      setMessage('Finish editing the current entry before exporting.');
      input.current?.focus();
      return;
    }
    try {
      saveReport({ name: report.name.trim() || 'Untitled case', notes: ordered.map((n) => n.note) }, json);
      if (json) saved.current = report;
    } catch {
      setMessage('Download unavailable. Your entries are still open.');
      return;
    }
    setMessage(
      json ? 'JSON prepared. Use Open case to continue later.' : 'Handoff prepared with saved entries only.',
    );
  };
  function confirmClose(keep: boolean) {
    if (keep) {
      const notes = [...report.notes];
      if (draft.text.trim() || edit !== null) {
        if (!draft.text.trim() || !draft.time || !canAdd) {
          setCloseError('Return to the case and finish or clear the current entry before saving.');
          return;
        }
        notes[edit ?? notes.length] = { ...draft, text: draft.text.trim() };
      }
      notes.sort((a, b) => a.time.localeCompare(b.time));
      try {
        saveReport({ name: report.name.trim() || 'Untitled case', notes }, true);
      } catch {
        setCloseError('The download could not start. Cancel to keep the case open.');
        return;
      }
    }
    setClosing(false);
    window.dispatchEvent(new CustomEvent('desktop-confirm-close', { detail: { id: 'case-notes' } }));
  }
  return (
    <div className={s.stack}>
      {closing && <dialog ref={dialog} aria-label="Save changes before closing?" className={f.closePrompt}
        onCancel={event => { event.preventDefault(); setClosing(false); }}>
        <h2>Save changes before closing?</h2>
        <p>Save a JSON copy to reopen this case later. Closing without saving discards your edits.</p>
        {draft.text.trim() && <p>The current entry will be included in the copy.</p>}
        {closeError && <p role="alert" className={s.warn}>{closeError}</p>}
        <div className={s.actions}>
          <button type="button" onClick={() => setClosing(false)}>Cancel</button>
          <button type="button" onClick={() => confirmClose(false)}>Discard and close</button>
          <button type="button" className={s.primary} onClick={() => confirmClose(true)}>Save and close</button>
        </div>
      </dialog>}
      <div className={s.toolbar}>
        <div className={s.actions}>
          <button type="button" onClick={() => request({ name: '', notes: [] })}>
            New case
          </button>
          <button type="button" onClick={() => request(sample)}>
            Load sample
          </button>
          <label className={f.upload}>
            Open case
            <input aria-label="Open case"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void ask(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className={s.actions}>
          <button type="button" disabled={!report.notes.length} onClick={() => save(true)}>
            Save JSON
          </button>
          <button
            type="button"
            className={s.primary}
            disabled={!report.notes.length}
            onClick={() => save(false)}
          >
            Export handoff
          </button>
        </div>
      </div>
      {pending && (
        <div className={s.note} role="alert">
          <p>Replace this case and any unsaved entries with “{pending.name || 'Untitled case'}”?</p>
          <div className={s.actions}>
            <button type="button" onClick={() => replace(pending)}>
              Replace case
            </button>
            <button type="button" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <div className={s.columns}>
        <form
          className={s.panel}
          onSubmit={(e) => {
            e.preventDefault();
            if (!canAdd || !draft.text.trim() || !draft.time) return;
            const entry = { ...draft, text: draft.text.trim() };
            const notes =
              edit === null ? [...report.notes, entry] : report.notes.map((n, i) => (i === edit ? entry : n));
            setReport({ ...report, notes });
            cancel();
            setMessage(edit === null ? 'Entry added.' : 'Entry updated.');
            input.current?.focus();
          }}
        >
          <label>
            Case title
            <input aria-label="Case title"
              autoComplete="off"
              maxLength={100}
              value={report.name}
              placeholder="Untitled case"
              onChange={(e) => setReport({ ...report, name: e.target.value })}
            />
          </label>
          <div className={f.when}>
            <label>
              Time in UTC
              <input aria-label="Time in UTC"
                required
                type="datetime-local"
                max="9999-12-31T23:59"
                value={draft.time}
                onChange={(e) => setDraft({ ...draft, time: e.target.value })}
              />
            </label>
            <label>
              Entry type
              <select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as Note['kind'] })}
              >
                {['Observation', 'Action', 'Follow-up'].map((kind) => (
                  <option key={kind}>{kind}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Entry
            <textarea aria-label="Entry"
              ref={input}
              required
              rows={3}
              maxLength={1200}
              spellCheck={false}
              value={draft.text}
              placeholder="What happened? Include the source and next action."
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            />
          </label>
          <div className={s.actions}>
            <button type="submit" disabled={!draft.text.trim() || !canAdd || !!pending} className={s.primary}>
              {edit === null ? 'Add entry' : 'Update entry'}
            </button>
            {(edit !== null || draft.text) && (
              <button type="button" onClick={cancel}>
                {edit !== null ? 'Cancel edit' : 'Clear entry'}
              </button>
            )}
          </div>
          <p className={s.muted} role="status">
            {message ||
              (!canAdd
                ? '100 entries reached.'
                : 'Keep a copy before closing. Only added entries are exported.')}
          </p>
        </form>
        <section className={s.panel} data-result="">
          <div className={s.toolbar}>
            <h2>Timeline</h2>
            <span className={s.badge}>{ordered.length} / 100</span>
          </div>
          {!ordered.length && <p className={s.muted}>Add the first observation to start the timeline.</p>}
          <ol className={s.list}>
            {ordered.map(({ note, index }) => (
              <li key={index}>
                <div className={s.toolbar}>
                  <time dateTime={note.time + 'Z'}>{note.time.replace('T', ' ')} UTC</time>
                  <span className={s.badge}>{note.kind}</span>
                </div>
                <p className={f.entry}>{note.text}</p>
                {removing === index ? (
                  <div className={s.actions}>
                    <button
                      type="button"
                      onClick={() => {
                        setReport({ ...report, notes: report.notes.filter((_, i) => i !== index) });
                        setRemoving(null);
                        setMessage('Entry removed.');
                      }}
                    >
                      Confirm removal
                    </button>
                    <button type="button" onClick={() => setRemoving(null)}>
                      Keep entry
                    </button>
                  </div>
                ) : (
                  <div className={s.actions}>
                    <button
                      type="button"
                      disabled={edit !== null || !!draft.text}
                      onClick={() => {
                        setRemoving(null);
                        setEdit(index);
                        setDraft(note);
                        input.current?.focus();
                      }}
                    >
                      Edit
                    </button>
                    <button type="button" disabled={edit !== null} onClick={() => setRemoving(index)}>
                      Remove
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
