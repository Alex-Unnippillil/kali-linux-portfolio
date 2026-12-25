import { useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';

export default function ClipboardManager() {
  const [text, setText] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const remember = (value: string) => {
    if (value) setItems((previous) => [value, ...previous.filter((item) => item !== value)].slice(0, 10));
  };

  const read = async () => {
    setBusy(true);
    try {
      const value = await navigator.clipboard.readText();
      setText(value);
      remember(value);
      setStatus(value ? 'Text added to history.' : 'The clipboard has no text.');
    } catch {
      setStatus('Clipboard access unavailable. Paste into the text box instead.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    setBusy(true);
    const success = await copyToClipboard(text);
    setBusy(false);
    if (success) remember(text);
    setStatus(success ? 'Copied.' : 'Copy failed. Select the text and use your system copy command.');
  };

  const action = 'min-h-11 rounded-md bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 focus-visible:outline-sky-300 disabled:opacity-50';
  return (
    <section aria-label="Clipboard manager" className="min-h-full space-y-4 bg-slate-950 p-4 text-slate-100">
      <p className="text-sm text-slate-300">Read or copy text on demand. History stays in this window and clears when you close it.</p>
      <label className="block text-sm font-medium">
        Clipboard text
        <textarea aria-label="Clipboard text" className="mt-2 block min-h-28 w-full rounded-md border border-slate-600 bg-slate-900 p-3 focus-visible:outline-sky-300"
          value={text} disabled={busy} onChange={(event) => { setText(event.target.value); setStatus(''); }} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={action} disabled={busy} onClick={read}>Read clipboard</button>
        <button className={action} disabled={busy || !text} onClick={copy}>Copy text</button>
        <button className={action} disabled={busy || (!items.length && !text)}
          onClick={() => { setItems([]); setText(''); setStatus('Window history cleared.'); }}>Clear history</button>
      </div>
      <p role="status" className="text-sm text-sky-200">{status}</p>
      <h2 className="text-sm font-semibold">Recent text</h2>
      {!items.length && <p className="text-sm text-slate-400">The last ten entries will appear here.</p>}
      <ol className="divide-y divide-slate-700">
        {items.map((value) => (
          <li key={value}>
            <button className="block w-full truncate rounded px-2 py-3 text-left hover:bg-slate-800 focus-visible:outline-sky-300"
              disabled={busy} onClick={() => { setText(value); setStatus('Entry selected.'); }}>{value}</button>
          </li>
        ))}
      </ol>
    </section>
  );
}
