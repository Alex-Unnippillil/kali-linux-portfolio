import { useRef, useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';

const initial = '#38BDF8';
export default function ColorPicker() {
  const [color, setColor] = useState(initial);
  const [recent, setRecent] = useState([initial]);
  const [status, setStatus] = useState('');
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const request = useRef(0);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const copy = async (value: string) => {
    const id = ++request.current;
    const copied = await copyToClipboard(value);
    if (id === request.current) setStatus(copied ? `Copied ${value}` : 'Select the value and copy it manually.');
  };
  const select = (value: string) => {
    request.current++;
    setDraft(value);
    setInvalid(false);
    setColor(value);
    setStatus('');
    setRecent((items) => [value, ...items.filter((item) => item !== value)].slice(0, 12));
  };
  return (
    <section className="h-full space-y-3 overflow-auto bg-slate-950 p-4 text-slate-100" aria-label="Color picker">
      <label className="block text-sm font-semibold">Choose a color
        <input type="color" aria-label="Choose a color" value={color.toLowerCase()} onChange={(event) => select(event.target.value.toUpperCase())}
          className="mt-2 h-28 w-full cursor-pointer rounded-xl border border-slate-600 bg-slate-900 p-1" />
      </label>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const hex = draft.trim().replace(/^#/, '');
        if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) { setInvalid(true); return; }
        select('#' + (hex.length === 3 ? hex.replace(/./g, '$&$&') : hex).toUpperCase());
      }}>
        <label className="min-w-28 flex-1 text-sm font-semibold">Hex color
          <input aria-label="Hex color" className="mt-1 block min-h-11 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 font-mono text-base"
            value={draft} spellCheck={false} aria-invalid={invalid} onChange={event => {
              request.current++;
              setDraft(event.target.value); setInvalid(false); setStatus('');
            }} />
        </label>
        <button type="submit" className="min-h-11 rounded-lg bg-sky-300 px-5 font-semibold text-slate-950 hover:bg-sky-200">Apply</button>
      </form>
      {invalid && <p role="alert" className="text-sm text-amber-200">Use 3 or 6 hex digits, like #F3A or #FF33AA.</p>}
      {[color, `rgb(${rgb.join(', ')})`].map((value) => (
        <div key={value} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900 p-1 pl-3">
          <code className="select-all text-sm">{value}</code>
          <button className="min-h-11 rounded-md bg-slate-700 px-4 text-sm hover:bg-slate-600 focus-visible:outline-sky-300"
            onClick={() => copy(value)}>Copy {value === color ? 'hex' : 'RGB'}</button>
        </div>
      ))}
      <p role="status" className="text-sm text-sky-200">{status}</p>
      <h2 className="text-sm font-semibold">Recent colors</h2>
      <div className="flex flex-wrap gap-2">
        {recent.map((value) => <button key={value} aria-label={`Choose ${value}`} title={value} aria-pressed={color === value}
          onClick={() => select(value)} className="h-11 w-11 rounded-md border border-slate-400 aria-pressed:ring-2 aria-pressed:ring-white focus-visible:outline-sky-300"
          style={{ backgroundColor: value }} />)}
      </div>
    </section>
  );
}
