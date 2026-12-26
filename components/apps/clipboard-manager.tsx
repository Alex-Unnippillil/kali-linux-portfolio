import { useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';

export default function ClipboardManager() {
  const [text, setText] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const remember = (value: string) => {
    if (value) setItems((previous) => [value, ...previous.filter((item) => item !== value)].slice(0, 10));
  };

  const read = async () => {
    setBusy(true);
    try {
      const value = await navigator.clipboard.readText();
      if (value) setText(value);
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
    <section aria-label="Clipboard manager" className="h-full space-y-3 overflow-auto bg-slate-950 p-4 text-slate-100">
      <header className="rounded-xl border border-sky-300/20 bg-sky-400/10 p-3">
        <h2 className="font-semibold text-sky-200">Session clipboard</h2>
        <p className="text-sm text-slate-300">Read or copy on demand. Closing this window clears its history.</p>
      </header>
      <label className="block text-sm font-medium">
        <span className="flex justify-between gap-2">Clipboard text <span className="text-slate-400">{Array.from(text).length} characters</span></span>
        <textarea aria-label="Clipboard text" placeholder="Paste here or read the clipboard" className="mt-2 block min-h-28 w-full rounded-lg border border-slate-600 bg-slate-900 p-3 text-base focus-visible:outline-sky-300"
          value={text} disabled={busy} onChange={(event) => { setText(event.target.value); setStatus(''); }} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={action} disabled={busy} onClick={read}>Read clipboard</button>
        <button className="min-h-11 rounded-md bg-sky-300 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-200 disabled:opacity-50" disabled={busy || !text} onClick={copy}>Copy text</button>
        <button className={action} aria-expanded={!hidden} onClick={() => setHidden((value) => !value)}>
          {hidden ? 'Show history' : 'Hide history'}
        </button>
        <button className={action} disabled={busy || (!items.length && !text)}
          onClick={() => { setItems([]); setText(''); setStatus('Window history cleared.'); }}>Clear history</button>
      </div>
      <p role="status" className="text-sm text-sky-200">{status}</p>
      <h2 className="flex justify-between text-sm font-semibold">Recent text <span className="text-slate-400">{items.length} / 10</span></h2>
      {hidden ? <p className="text-sm text-slate-400">History hidden. The current text box stays visible.</p> : <>
      {!items.length && <p className="text-sm text-slate-400">The last ten entries will appear here.</p>}
      <ol className="divide-y divide-slate-700">
        {items.map((value, index) => (
          <li key={value} className="flex items-center gap-2">
            <button className="min-w-0 flex-1 truncate rounded px-2 py-3 text-left hover:bg-slate-800 focus-visible:outline-sky-300"
              disabled={busy} onClick={() => { setText(value); setStatus('Entry selected.'); }}>{value}</button>
            <button className="min-h-11 rounded px-2 text-sm text-slate-300 hover:bg-slate-800 focus-visible:outline-sky-300"
              aria-label={`Remove entry ${index + 1}`} disabled={busy}
              onClick={() => { setItems(items.filter((item) => item !== value)); setStatus('Removed from history.'); }}>Remove</button>
          </li>
        ))}
      </ol>
      </>}
    </section>
  );
}
