import React, { useEffect, useId, useRef, useState } from 'react';
import { ImportIssue, importLimit } from './ReviewImports';
import s from './Toolkit.module.css';
import c from './ReviewTools.module.css';

type Props = {
  journal?: boolean;
  imported: boolean;
  apply: (text: string | null) => void;
  children?: React.ReactNode;
};

export default function ReviewImportPanel({ journal, imported, apply, children }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const paste = useRef<HTMLTextAreaElement>(null);
  const reader = useRef<FileReader | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const fileLabel = journal ? 'Journal file' : 'CycloneDX file';
  const pasteLabel = journal ? 'Journal JSON lines' : 'CycloneDX JSON';

  useEffect(() => () => reader.current?.abort(), []);

  function close() {
    reader.current?.abort();
    reader.current = null;
    setBusy(false);
    setIssue('');
    setOpen(false);
    toggle.current?.focus();
  }

  function processInput(text: string) {
    setBusy(false);
    if (paste.current) paste.current.value = '';
    try {
      apply(text);
      close();
    } catch (error) {
      setIssue(error instanceof ImportIssue ? error.message : 'The input could not be read. Check the format.');
    }
  }

  function readFile(file: File) {
    if (file.size > importLimit) {
      setIssue('Use a file or paste up to 1 MiB.');
      return;
    }
    setIssue('');
    setBusy(true);
    const input = new FileReader();
    reader.current = input;
    input.onload = () => {
      reader.current = null;
      processInput(String(input.result));
    };
    input.onerror = () => {
      reader.current = null;
      setBusy(false);
      setIssue('Could not read the selected file.');
    };
    input.readAsText(file);
  }

  return (
    <div className={s.stack}>
      <div className={s.toolbar}>
        <span className={s.badge}>{imported ? (journal ? 'Local journal' : 'Local CycloneDX') : 'Sample data'}</span>
        <div className={s.actions}>
          {!imported && children}
          {imported && <button type="button" onClick={() => { apply(null); close(); }}>Use sample</button>}
          <button ref={toggle} type="button" aria-expanded={open} aria-controls={open ? panelId : undefined}
            onClick={() => open ? close() : setOpen(true)}>
            {open ? 'Cancel import' : journal ? 'Import journal' : 'Import CycloneDX'}
          </button>
        </div>
      </div>
      {open && (
        <section id={panelId} className={s.note + ' ' + s.stack}>
          <p>{journal ?
            'One JSON object per line. Units get anonymous labels. Only priority counts and last event times are shown. Remove private details first.' :
            'Choose a CycloneDX document or paste its JSON. Import up to 500 components, including nested ones.'}</p>
          <label>{fileLabel} · {journal ? '2,000 lines · ' : ''}1 MiB maximum
            <input type="file" aria-label={fileLabel} accept={journal ? '.json,.jsonl,.ndjson,.txt,.log' : '.json,.cdx,application/json'}
              disabled={busy} onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) readFile(file);
              }} />
          </label>
          <label>{pasteLabel}
            <textarea aria-label={pasteLabel} ref={paste} rows={3} autoComplete="off" spellCheck={false}
              className={c.paste} disabled={busy} placeholder={journal ? 'Paste sanitized journal records' : 'Paste a JSON document'}
              onPaste={e => {
                if (new Blob([e.clipboardData.getData('text')]).size > importLimit) {
                  e.preventDefault();
                  setIssue('Use a file or paste up to 1 MiB.');
                }
              }} />
          </label>
          <div className={s.actions}>
            <button className={s.primary} type="button" disabled={busy}
              onClick={() => processInput(paste.current?.value ?? '')}>
              {busy ? 'Reading…' : journal ? 'Summarize events' : 'Import components'}
            </button>
            <span className={s.muted}>Input clears after review.</span>
          </div>
          {issue && <p role="alert" className={s.warn}>{issue} Current results are unchanged.</p>}
        </section>
      )}
    </div>
  );
}
