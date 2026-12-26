import React, { useState } from 'react';
import { formatGameKey } from '../../../../../utils/gameInput';

interface Props {
  mapping: Record<string, string>;
  setKey: (action: string, key: string) => string | null;
  actions: Record<string, string>;
}

const InputRemap: React.FC<Props> = ({ mapping, setKey, actions }) => {
  const [waiting, setWaiting] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const capture = (e: React.KeyboardEvent, action: string) => {
    if (waiting !== action || e.key === 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing || e.key === '?') {
      setMessage('Choose a game key without Ctrl, Alt or Command. The ? key opens Help.');
      return;
    }
    if (e.key !== 'Escape') {
      const conflict = setKey(action, e.key);
      setMessage(conflict ? 'Swapped with ' + conflict : null);
    }
    setWaiting(null);
  };

  return (
    <div className="space-y-2">
      {Object.keys(actions).map((action) => (
        <div key={action} className="flex items-center justify-between">
          <span className="mr-2 capitalize">{action}</span>
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setWaiting(action);
              setMessage(null);
            }}
            onKeyDown={(event) => capture(event, action)}
            onBlur={() => setWaiting(null)}
            className="px-2 py-1 bg-gray-700 rounded focus:outline-none focus:ring"
          >
            {waiting === action ? 'Press key...' : formatGameKey(mapping[action])}
          </button>
        </div>
      ))}
      {message && <div role="status" className="text-sm text-yellow-300">{message}</div>}
    </div>
  );
};

export default InputRemap;
