import { useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';

const initial = '#38BDF8';
export default function ColorPicker() {
  const [color, setColor] = useState(initial);
  const [recent, setRecent] = useState([initial]);
  const [status, setStatus] = useState('');
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const copy = async (value: string) => {
    setStatus(await copyToClipboard(value) ? `Copied ${value}` : 'Select the value and copy it manually.');
  };
  const select = (value: string) => {
    setColor(value);
    setStatus('');
    setRecent((items) => [value, ...items.filter((item) => item !== value)].slice(0, 12));
  };
  return (
    <section className="min-h-full space-y-4 bg-slate-950 p-5 text-slate-100" aria-label="Color picker">
      <label className="block text-sm font-semibold">Choose a color
        <input type="color" aria-label="Choose a color" value={color} onChange={(event) => select(event.target.value.toUpperCase())}
          className="mt-3 h-32 w-full cursor-pointer rounded-lg border border-slate-600 bg-slate-900 p-1" />
      </label>
      {[color, `rgb(${rgb.join(', ')})`].map((value) => (
        <div key={value} className="flex flex-wrap items-center justify-between gap-2">
          <code>{value}</code>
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
