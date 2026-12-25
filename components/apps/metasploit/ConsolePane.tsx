import React from 'react';

interface ConsolePaneProps {
  output: string;
}

const ConsolePane: React.FC<ConsolePaneProps> = ({ output }) => {
  const lines = output.split('\n');
  const [notice, setNotice] = React.useState('');
  const copyLine = async (line: string) => {
    try {
      await navigator.clipboard.writeText(line);
      setNotice('Line copied');
    } catch {
      setNotice('Clipboard unavailable. Select the text to copy it manually.');
    }
  };
  return (
    <div className="flex-grow bg-black text-green-400 font-mono overflow-auto">
      <p role="status" className="text-xs text-white">{notice}</p>
      {lines.map((line, idx) => (
        <div key={idx} className="group relative flex items-center min-h-10 gap-2 px-2">
          <span className="min-w-0 flex-grow select-text whitespace-pre-wrap [overflow-wrap:anywhere]">{line || '\u00A0'}</span>
          <button
            type="button"
            aria-label="Copy line"
            onClick={() => copyLine(line)}
            className="shrink-0 opacity-80 hover:opacity-100 focus-visible:opacity-100 text-xs px-1 rounded bg-gray-700 text-white"
          >
            Copy
          </button>
        </div>
      ))}
    </div>
  );
};

export default ConsolePane;
