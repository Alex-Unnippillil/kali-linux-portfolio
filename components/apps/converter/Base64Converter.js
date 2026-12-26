import React, { useState } from 'react';
import { formatBytes, formatDuration } from './format';

const Base64Converter = () => {
  const [text, setText] = useState('');
  const [base64, setBase64] = useState('');

  const [error, setError] = useState('');

  const handleTextChange = (e) => {
    const value = e.target.value;
    setText(value);
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    setBase64(window.btoa(binary));
    setError('');
  };

  const handleBase64Change = (e) => {
    const value = e.target.value;
    setBase64(value);
    try {
      const bytes = Uint8Array.from(window.atob(value), (char) => char.charCodeAt(0));
      setText(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      setError('');
    } catch {
      setText('');
      setError('Enter valid Base64 containing UTF-8 text.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 text-white p-3 flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-sky-200">Base64 Converter</h2>
      <label className="flex flex-col">
        Text
        <textarea
          className="rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
          aria-label="Text"
          value={text}
          onChange={handleTextChange}
          rows={3}
        />
      </label>
      <label className="flex flex-col">
        Base64
        <textarea
          className="rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
          aria-label="Base64"
          value={base64}
          onChange={handleBase64Change}
          rows={3}
        />
      </label>
      {error && <p role="alert" className="text-red-200">{error}</p>}
      <details>
        <summary>Examples</summary>
        <ul className="list-disc ml-4">
          <li>{formatBytes(1536)} = 1536 bytes</li>
          <li>{formatDuration(3661)} = 3661 seconds</li>
        </ul>
      </details>
    </div>
  );
};

export default Base64Converter;

