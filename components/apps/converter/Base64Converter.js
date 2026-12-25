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
    <div className="bg-gray-700 text-white p-4 rounded flex flex-col gap-2">
      <h2 className="text-xl mb-2">Base64 Converter</h2>
      <label className="flex flex-col">
        Text
        <textarea
          className="bg-white text-black p-1 rounded"
          aria-label="Text"
          value={text}
          onChange={handleTextChange}
          rows={3}
        />
      </label>
      <label className="flex flex-col">
        Base64
        <textarea
          className="bg-white text-black p-1 rounded"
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

