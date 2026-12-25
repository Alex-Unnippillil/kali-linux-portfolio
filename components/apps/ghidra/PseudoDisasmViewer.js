import React, { useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import demo from '../../../public/demo-data/ghidra/pseudocode.json';

export default function PseudoDisasmViewer() {
  const [hover, setHover] = useState(null);
  const [feedback, setFeedback] = useState('');
  const handleCopy = async (text) => {
    setFeedback(await copyToClipboard(text) ? 'Copied line.' : 'Copy unavailable. Select the line manually.');
  };

  const renderColumn = (key, label, descId) => (
    <pre
      aria-label={label}
      aria-describedby={descId}
      className="w-1/2 overflow-auto p-2 whitespace-pre-wrap"
    >
      {demo.snippet.map((line, idx) => (
        <button type="button"
          key={`${key}-${idx}`}
          onFocus={() => setHover(idx)}
          onBlur={() => setHover(null)}
          onMouseEnter={() => setHover(idx)}
          onMouseLeave={() => setHover(null)}
          onClick={() => handleCopy(line[key])}
          className={`block w-full text-left cursor-pointer ${
            hover === idx ? 'bg-yellow-700' : ''
          }`}
        >
          {line[key]}
        </button>
      ))}
    </pre>
  );

  return (
    <div className="w-full h-48 flex border-t border-gray-700 bg-gray-800 text-sm text-gray-100">
      <p role="status" className="sr-only">{feedback}</p>
      <p id="pseudo-desc" className="sr-only">
        Pseudocode pane. Lines highlight with matching assembly and copy on click.
      </p>
      <p id="asm-desc" className="sr-only">
        Disassembly pane. Lines highlight with matching pseudocode and copy on click.
      </p>
      {renderColumn('pseudo', 'Pseudocode', 'pseudo-desc')}
      {renderColumn('asm', 'Disassembly', 'asm-desc')}
    </div>
  );
}

